import type { Clock } from '@solstice/config';
import { asCustomerId, type CustomerId, type UtcInstant } from '@solstice/domain';

import { alpacaInstrument } from '../venue-gateway/alpaca/instruments.ts';
import { DEFAULT_EXPERIMENT_LIMITS, type ExperimentRiskLimits } from '../venue-gateway/experiment/policy.ts';
import { HeliosExperimentDesk } from '../venue-gateway/experiment/desk.ts';
import { krakenInstrument } from '../venue-gateway/kraken/instruments.ts';
import type { HeliosVenueOrderGateway } from '../venue-gateway/types.ts';
import { asEconomicWorkOrderId } from '../ids.ts';
import type { HeliosRunnerKernelGate, HeliosRunnerRiskGate, HeliosRunnerVenueLane } from './ports.ts';

export function createRunnerVenueLane(input: {
  readonly laneId: string;
  readonly gateway: HeliosVenueOrderGateway;
  readonly clock: Clock;
  readonly kernelGate: HeliosRunnerKernelGate;
  readonly startingCashMinorUnits: bigint;
  readonly environment?: 'SIMULATION' | 'LIVE';
  readonly liveCapability?: string;
  readonly limits?: ExperimentRiskLimits;
}): HeliosRunnerVenueLane & { readonly desk: HeliosExperimentDesk; readonly customerId: CustomerId } {
  const customerId = asCustomerId(`helios_experiment_${input.laneId}`);
  const workOrderId = asEconomicWorkOrderId(`ewo_helios_experiment_${input.laneId}`);
  const operationIds: string[] = [];

  const desk = new HeliosExperimentDesk({
    experimentId: input.laneId,
    gateway: input.gateway,
    clock: input.clock,
    kernelPermits: ({ customerId: cid, workOrderId: wo, proposalId }) => {
      const decision = input.kernelGate({
        customerId: cid,
        workOrderId: wo,
        proposalId,
        venueId: input.gateway.venueId,
        instrumentId: 'n/a',
        side: 'BUY',
        quantityUnits: '0',
        now: input.clock.now(),
      });
      return decision.permitted
        ? { permitted: true, authorityReference: decision.authorityReference }
        : { permitted: false, authorityReference: null };
    },
    startingCashMinorUnits: input.startingCashMinorUnits,
    mode: 'AUTONOMOUS',
    environment: input.environment ?? 'SIMULATION',
    limits: input.limits ?? DEFAULT_EXPERIMENT_LIMITS,
    lotDecimals: (instrumentId) =>
      alpacaInstrument(instrumentId)?.lotDecimals ?? krakenInstrument(instrumentId)?.lotDecimals ?? 8,
    orderMinUnits: (instrumentId) =>
      alpacaInstrument(instrumentId)?.orderMinUnits ?? krakenInstrument(instrumentId)?.orderMinUnits ?? null,
    ...(input.liveCapability ? { liveCapability: input.liveCapability } : {}),
  });

  let ordersSubmittedThisCycle = 0;

  const lane: HeliosRunnerVenueLane & { readonly desk: HeliosExperimentDesk; readonly customerId: CustomerId } = {
    desk,
    customerId,
    venueId: input.gateway.venueId,
    async pumpAndReconcile({ now }) {
      await desk.refreshQuotes();
      await desk.sync();
      const snap = desk.snapshot();
      const drift = snap.venueCashDriftMinorUnits;
      const mismatch =
        drift !== null && drift !== '0' && (() => {
          try {
            return BigInt(drift) > 100n || BigInt(drift) < -100n;
          } catch {
            return true;
          }
        })();
      void now;
      return {
        ordersSubmitted: ordersSubmittedThisCycle,
        operationIds: Object.freeze([...operationIds]),
        reconciliationMismatch: mismatch,
        mismatchDetail: mismatch ? `venue cash drift ${drift}` : null,
      };
    },
    async proposeOrder(proposal) {
      const risk = proposal.risk({
        venueId: input.gateway.venueId,
        strategyId: proposal.strategyId,
        now: proposal.now,
      });
      if (!risk.permits) return 'BLOCKED';

      const kernel = proposal.kernel({
        customerId,
        workOrderId,
        proposalId: proposal.proposalId,
        venueId: input.gateway.venueId,
        instrumentId: proposal.instrumentId,
        side: proposal.side,
        quantityUnits: proposal.quantityUnits,
        now: proposal.now,
      });
      if (!kernel.permitted) return 'BLOCKED';

      await desk.refreshQuotes();
      const result = await desk.propose(
        {
          proposalId: proposal.proposalId,
          instrumentId: proposal.instrumentId,
          side: proposal.side,
          quantityUnits: proposal.quantityUnits,
          orderType: 'MARKET',
          rationale: proposal.rationale,
        },
        'helios-runner',
      );
      if (result.decision.outcome === 'BLOCK' || result.decision.outcome === 'SHADOW_ONLY') return 'BLOCKED';
      if (!result.orderId) return 'SKIPPED';
      const order = desk.service.store.getOrder(result.orderId as never);
      if (order) operationIds.push(order.externalOperationId);
      if (result.status !== null && result.status !== 'PROPOSED') {
        ordersSubmittedThisCycle += 1;
      }
      return 'SUBMITTED';
    },
    async cancelOpenOrders(actor) {
      await desk.engageKillSwitch(actor, 'runner cancel open orders');
    },
    resetCycleCounters() {
      ordersSubmittedThisCycle = 0;
    },
  } as HeliosRunnerVenueLane & {
    readonly desk: HeliosExperimentDesk;
    readonly customerId: CustomerId;
    resetCycleCounters: () => void;
  };

  return lane;
}