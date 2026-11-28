/**
 * SFF3 lifecycle vocabulary with mappings to canonical domain events in packages/events.
 * Prefer emitting the canonical event; use SFF3 stage labels for correlation and observability.
 */

export const SFF3_LIFECYCLE_STAGES = [
  'EconomicIntentCreated',
  'AuthorizationRequested',
  'AuthorizationGranted',
  'FundsReserved',
  'SettlementSubmitted',
  'SettlementFinalized',
  'ReconciliationCompleted',
  'EvidenceCommitted',
  'TransactionRejected',
  'SettlementExceptionRaised',
] as const;

export type Sff3LifecycleStage = (typeof SFF3_LIFECYCLE_STAGES)[number];

/**
 * Maps each SFF3 lifecycle stage to an existing canonical event type where one exists.
 * `null` means the stage is modeled via correlation segments until a dedicated event lands.
 */
export const SFF3_LIFECYCLE_CANONICAL_EVENT: Readonly<Record<Sff3LifecycleStage, string | null>> =
  Object.freeze({
    EconomicIntentCreated: null,
    AuthorizationRequested: 'PolicyReviewRequested',
    AuthorizationGranted: 'KernelDecisionRecorded',
    FundsReserved: 'HoldCreated',
    SettlementSubmitted: 'PaymentSubmitted',
    SettlementFinalized: 'PaymentSettled',
    ReconciliationCompleted: 'StatementGenerated',
    EvidenceCommitted: 'EvidenceCreated',
    TransactionRejected: 'PaymentFailed',
    SettlementExceptionRaised: 'PaymentFailed',
  });

export function lifecycleStageNamespace(stage: Sff3LifecycleStage): string {
  return `sff3.lifecycle.${stage}`;
}