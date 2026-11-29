export type MeasuredRecoveryObjective = {
  readonly subsystemId: string;
  readonly rtoTargetSeconds: number;
  readonly rpoTargetSeconds: number;
  readonly zeroDataLossGuaranteed: boolean;
  readonly basis: string;
  readonly measuredRtoSeconds: number | null;
  readonly measuredRpoSeconds: number | null;
};

export const SFF3_RECOVERY_OBJECTIVES: readonly MeasuredRecoveryObjective[] = Object.freeze([
  Object.freeze({
    subsystemId: 'ledger-journals',
    rtoTargetSeconds: 300,
    rpoTargetSeconds: 60,
    zeroDataLossGuaranteed: false,
    basis: 'Single primary PostgreSQL in sandbox; PITR depends on operator backup schedule.',
    measuredRtoSeconds: null,
    measuredRpoSeconds: null,
  }),
  Object.freeze({
    subsystemId: 'evidence-vault',
    rtoTargetSeconds: 120,
    rpoTargetSeconds: 0,
    zeroDataLossGuaranteed: false,
    basis: 'Append-only in-process or DB-backed; chain verify on restore.',
    measuredRtoSeconds: null,
    measuredRpoSeconds: null,
  }),
  Object.freeze({
    subsystemId: 'atlas-settlement-operations',
    rtoTargetSeconds: 600,
    rpoTargetSeconds: 120,
    zeroDataLossGuaranteed: false,
    basis: 'Durable operation store + provider query; unknown outcomes remain explicit.',
    measuredRtoSeconds: null,
    measuredRpoSeconds: null,
  }),
  Object.freeze({
    subsystemId: 'nexus-relay-messages',
    rtoTargetSeconds: 1800,
    rpoTargetSeconds: 600,
    zeroDataLossGuaranteed: false,
    basis: 'Multi-relay replication; encrypted at rest; financial state not carried in relay payload.',
    measuredRtoSeconds: null,
    measuredRpoSeconds: null,
  }),
  Object.freeze({
    subsystemId: 'blockchain-consensus',
    rtoTargetSeconds: 600,
    rpoTargetSeconds: 30,
    zeroDataLossGuaranteed: false,
    basis: 'BFT safety within validator set; stale signer fencing required on restore.',
    measuredRtoSeconds: null,
    measuredRpoSeconds: null,
  }),
  Object.freeze({
    subsystemId: 'helios-agent-tasks',
    rtoTargetSeconds: 3600,
    rpoTargetSeconds: 3600,
    zeroDataLossGuaranteed: false,
    basis: 'Recommendation-only on outage; mandates and authority independent of model.',
    measuredRtoSeconds: null,
    measuredRpoSeconds: null,
  }),
]);

export function recordMeasuredRecovery(
  subsystemId: string,
  measured: { readonly rtoSeconds: number; readonly rpoSeconds: number },
): readonly MeasuredRecoveryObjective[] {
  return SFF3_RECOVERY_OBJECTIVES.map((row) =>
    row.subsystemId === subsystemId
      ? Object.freeze({
          ...row,
          measuredRtoSeconds: measured.rtoSeconds,
          measuredRpoSeconds: measured.rpoSeconds,
        })
      : row,
  );
}