/**
 * ATLAS EGSE — machine-readable spendability reason codes (SFF3-009).
 * Stable for user-facing, institutional, and administrative surfaces.
 */

export const SPENDABILITY_REASON_CODES = [
  'INSTITUTION_UNAVAILABLE',
  'ACCOUNT_OWNERSHIP_FAILED',
  'ACCOUNT_STATUS_BLOCKED',
  'FINANCIAL_STATE_UNVERIFIED',
  'EVIDENCE_STALE',
  'SOURCE_SEQUENCE_BROKEN',
  'RECONCILIATION_UNRESOLVED',
  'CURRENCY_INCOMPATIBLE',
  'INSUFFICIENT_AVAILABLE_BALANCE',
  'RESERVATION_CONFLICT',
  'RESTRICTED_FUNDS',
  'TRANSACTION_LIMIT_EXCEEDED',
  'PERIODIC_LIMIT_EXCEEDED',
  'AGENT_MANDATE_REVOKED',
  'AGENT_MANDATE_RESTRICTED',
  'COUNTERPARTY_INELIGIBLE',
  'JURISDICTION_DENIED',
  'FRAUD_OR_SANCTIONS_BLOCK',
  'RISK_ENGINE_BLOCK',
  'KERNEL_REFUSED',
  'REQUEST_EXPIRED',
  'DECISION_EXPIRED',
  'CONFLICTING_BALANCES',
  'AI_CONFIDENCE_CANNOT_OVERRIDE',
  'EXECUTION_REEVALUATION_FAILED',
  'APPROVED_WITH_REDUCED_ELIGIBLE_AMOUNT',
] as const;

export type SpendabilityReasonCode = (typeof SPENDABILITY_REASON_CODES)[number];

export type SpendabilityReason = {
  readonly code: SpendabilityReasonCode;
  readonly message: string;
  readonly audience: 'USER' | 'INSTITUTION' | 'ADMIN';
};

export function reason(
  code: SpendabilityReasonCode,
  message: string,
  audience: SpendabilityReason['audience'] = 'INSTITUTION',
): SpendabilityReason {
  return Object.freeze({ code, message, audience });
}