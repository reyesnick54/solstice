import type { Clock } from '../../../../config/src/clock.ts';
import type { SettlementLegKind } from './taxonomy.ts';
import type { SettlementAmount, SettlementLegSubmissionOutcome } from './types.ts';
import type { AtlasSettlementLegId } from './ids.ts';

export type SettlementLegExecutionPort = {
  readonly legKind: SettlementLegKind;
  readonly railId: string;
  submit(input: {
    readonly legId: AtlasSettlementLegId;
    readonly idempotencyKey: string;
    readonly sourceAmount: SettlementAmount;
    readonly destinationAmount: SettlementAmount | null;
    readonly institutionId: string | null;
    readonly accountRef: string | null;
    readonly counterpartyRef: string;
    readonly simulationMode: 'SUCCESS' | 'UNAVAILABLE' | 'TIMEOUT_UNKNOWN' | 'ACCEPTED_ONLY';
  }): Promise<SettlementLegSubmissionOutcome>;
};

export type SimulationLegPortOptions = {
  readonly clock: Clock;
  readonly railId: string;
  readonly legKind: SettlementLegKind;
};

export class SimulationSettlementLegPort implements SettlementLegExecutionPort {
  readonly legKind: SettlementLegKind;
  readonly railId: string;
  private readonly clock: Clock;
  private readonly priorSubmissions = new Map<string, SettlementLegSubmissionOutcome>();

  constructor(options: SimulationLegPortOptions) {
    this.clock = options.clock;
    this.railId = options.railId;
    this.legKind = options.legKind;
  }

  async submit(input: Parameters<SettlementLegExecutionPort['submit']>[0]): Promise<SettlementLegSubmissionOutcome> {
    const prior = this.priorSubmissions.get(input.idempotencyKey);
    if (prior) {
      return prior;
    }

    if (input.simulationMode === 'UNAVAILABLE') {
      const outcome = Object.freeze({ kind: 'LEG_UNAVAILABLE' as const, reason: 'simulated rail unavailable' });
      this.priorSubmissions.set(input.idempotencyKey, outcome);
      return outcome;
    }

    if (input.simulationMode === 'TIMEOUT_UNKNOWN') {
      const outcome = Object.freeze({
        kind: 'SUBMISSION_UNKNOWN' as const,
        submissionRef: `sub_unknown_${input.legId}`,
        reason: 'provider timeout — execution result unknown',
      });
      this.priorSubmissions.set(input.idempotencyKey, outcome);
      return outcome;
    }

    const submissionRef = `sub_${this.railId}_${input.idempotencyKey}`;

    if (input.simulationMode === 'ACCEPTED_ONLY') {
      const outcome = Object.freeze({
        kind: 'ACCEPTED' as const,
        submissionRef,
        finalityStage: 'REQUEST_ACCEPTED' as const,
        httpStatusNotSettlementProof: true as const,
      });
      this.priorSubmissions.set(input.idempotencyKey, outcome);
      return outcome;
    }

    const outcome =
      this.legKind === 'PRISM_STABLECOIN_SETTLEMENT'
        ? Object.freeze({
            kind: 'PENDING' as const,
            submissionRef,
            finalityStage: 'PROVIDER_ACKNOWLEDGEMENT' as const,
          })
        : Object.freeze({
            kind: 'ACCEPTED' as const,
            submissionRef,
            finalityStage: 'IRREVERSIBLE_SETTLEMENT' as const,
            httpStatusNotSettlementProof: true as const,
          });
    this.priorSubmissions.set(input.idempotencyKey, outcome);
    void this.clock;
    return outcome;
  }
}

export function defaultSimulationLegPorts(clock: Clock): readonly SettlementLegExecutionPort[] {
  const kinds: SettlementLegKind[] = [
    'INSTITUTIONAL_BANK_TRANSFER',
    'INTERNAL_FIAT_LEDGER_POSTING',
    'NATIVE_BLOCKCHAIN_TRANSFER',
    'CUSTODY_MOVEMENT',
    'FX_CONVERSION',
    'EXTERNAL_PAYMENT_PROVIDER',
    'PRISM_STABLECOIN_SETTLEMENT',
  ];
  return kinds.map(
    (kind) =>
      new SimulationSettlementLegPort({
        clock,
        legKind: kind,
        railId: `sim-rail-${kind.toLowerCase()}`,
      }),
  );
}