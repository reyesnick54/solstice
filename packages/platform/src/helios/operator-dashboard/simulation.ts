import { FrozenClock, type Clock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import { HeliosExperimentDesk, SimulatedKrakenExchange, KrakenRestClient, KrakenNonceSource, KrakenVenueGateway } from '../venue-gateway/index.ts';
import { Exec13KillSwitchRegistry } from '../execution-connectivity/exec13/kill-switch.ts';
import type { HeliosOperatorDashboardBindings } from './service.ts';
import { HeliosOperatorDashboardService } from './service.ts';

const SECRET = Buffer.from('helios-operator-dashboard-sim-secret-0123456789').toString('base64');

export function createSimulationHeliosOperatorDashboard(input?: {
  readonly clock?: Clock;
  readonly executionLabel?: 'PAPER' | 'LIVE';
}): HeliosOperatorDashboardService {
  const clock = input?.clock ?? new FrozenClock(asUtcInstant('2026-12-14T12:00:00.000Z'));
  const exchange = new SimulatedKrakenExchange({ clock });
  exchange.addKey('sim-key', SECRET, ['query_funds', 'create_orders', 'cancel_orders', 'query_orders']);
  exchange.setBalance('ZUSD', '500.0000');
  exchange.setQuote('BTC_USD', '100000.0', '100010.0');
  const client = new KrakenRestClient({
    transport: exchange,
    credentials: { keyLabel: 'sim', read: () => ({ apiKey: 'sim-key', secretBase64: SECRET }) },
    nonces: new KrakenNonceSource(() => BigInt(Date.parse(clock.now()))),
  });
  const gateway = new KrakenVenueGateway({ client, now: () => clock.now() });
  const desk = new HeliosExperimentDesk({
    experimentId: 'helios_lab_primary',
    gateway,
    clock,
    kernelPermits: () => ({ permitted: true, authorityReference: 'auth_sim_operator' }),
    startingCashMinorUnits: 50_000n,
    mode: 'AUTONOMOUS',
    environment: input?.executionLabel === 'LIVE' ? 'LIVE' : 'SIMULATION',
  });
  const executionLabel = input?.executionLabel ?? 'PAPER';
  const bindings: HeliosOperatorDashboardBindings = Object.freeze({
    clock,
    defaultExecutionLabel: executionLabel,
    runnerHealthy: true,
    lastCycleAt: clock.now(),
    killSwitchRegistry: new Exec13KillSwitchRegistry(),
    desks: Object.freeze([
      Object.freeze({
        deskId: 'desk_kraken_lab',
        venueId: 'kraken_spot',
        executionLabel,
        runnerHealthy: true,
        killSwitchEngaged: () => desk.snapshot().killSwitchEngaged,
        lastCycleAt: () => clock.now(),
        snapshotPortfolio: () => {
          const snap = desk.snapshot();
          return Object.freeze({
            cashMinorUnits: snap.cashMinorUnits,
            currency: 'USD',
            asOf: snap.asOf,
            positions: Object.freeze(
              snap.positions.map((p) =>
                Object.freeze({
                  instrumentId: p.instrumentId,
                  assetClass: 'CRYPTO',
                  quantityUnits: p.units,
                  valueMinorUnits: p.valueMinorUnits ?? '0',
                }),
              ),
            ),
          });
        },
      }),
    ]),
    dataSources: Object.freeze([
      Object.freeze({ sourceId: 'md01_quotes', lastObservationAt: clock.now() }),
      Object.freeze({ sourceId: 'h08_observations', lastObservationAt: clock.now() }),
    ]),
    aiBudgetMinorUnits: '250000',
    aiSpentTodayMinorUnits: '4200',
    aiBudgetCurrency: 'USD',
    orders: Object.freeze([
      Object.freeze({
        orderId: 'ord_sim_001',
        venueId: 'kraken_spot',
        instrumentId: 'BTC_USD',
        side: 'BUY',
        status: 'FILLED',
        quantityUnits: '10000',
        executionLabel,
        createdAt: clock.now(),
      }),
    ]),
    fills: Object.freeze([
      Object.freeze({
        fillId: 'fill_sim_001',
        orderId: 'ord_sim_001',
        venueId: 'kraken_spot',
        quantityUnits: '10000',
        priceMinorUnits: '10001000',
        feeMinorUnits: '400',
        executionLabel,
        filledAt: clock.now(),
      }),
    ]),
    strategies: Object.freeze([
      Object.freeze({
        strategyId: 'str_btc_cash_v1',
        version: 'v1',
        state: 'SHADOW',
        capitalCapMinorUnits: '5000000',
        currency: 'USD',
        openPositionCount: 0,
        realizedMinorUnits: '0',
        unrealizedMinorUnits: '0',
        forwardEvidenceStatus: 'PENDING_REVIEW',
        executionLabel,
      }),
    ]),
    researchMemos: Object.freeze([
      Object.freeze({
        memoId: 'memo_sim_001',
        modelId: 's3m-primary',
        createdAt: clock.now(),
        evidenceRefs: Object.freeze(['ev_research_ctx_sim']),
        overlayFlags: Object.freeze(['SIMULATION_ONLY']),
        executionLabel,
      }),
    ]),
  });
  return new HeliosOperatorDashboardService(bindings);
}