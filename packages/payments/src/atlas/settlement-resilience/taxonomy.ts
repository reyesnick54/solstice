export const SETTLEMENT_FAILURE_CLASSIFICATIONS = [
  'PROVIDER_TIMEOUT',
  'UNKNOWN_PROVIDER_RESULT',
  'REJECTED_TRANSACTION',
  'EXPIRED_AUTHORIZATION',
  'INVALID_OR_EXPIRED_RESERVATION',
  'INSUFFICIENT_LIQUIDITY',
  'SETTLEMENT_FINALITY_REVERSAL',
  'EXTERNAL_CHAIN_REORGANIZATION',
  'CONFLICTING_SETTLEMENT_EVIDENCE',
  'DUPLICATE_INSTRUCTION',
  'PARTIAL_SETTLEMENT',
  'INSTITUTIONAL_OUTAGE',
  'NETWORK_PARTITION',
  'RECONCILIATION_MISMATCH',
  'COUNTERPARTY_FAILURE',
  'SECURITY_INCIDENT',
] as const;

export type SettlementFailureClassification = (typeof SETTLEMENT_FAILURE_CLASSIFICATIONS)[number];

export const SETTLEMENT_RECOVERY_STATES = [
  'EXCEPTION_DETECTED',
  'INVESTIGATION_PENDING',
  'STATUS_QUERY_PENDING',
  'EXTERNAL_RESULT_CONFIRMED',
  'SAFE_RETRY_ELIGIBLE',
  'COMPENSATION_REQUIRED',
  'APPROVAL_PENDING',
  'RECOVERY_EXECUTING',
  'RESOLVED',
  'ESCALATED',
] as const;

export type SettlementRecoveryState = (typeof SETTLEMENT_RECOVERY_STATES)[number];

export const TERMINAL_RECOVERY_STATES = ['RESOLVED'] as const satisfies readonly SettlementRecoveryState[];

export const ESCALATION_STATUSES = ['NONE', 'WARNING', 'CRITICAL', 'EXECUTIVE'] as const;
export type SettlementEscalationStatus = (typeof ESCALATION_STATUSES)[number];

export const SETTLEMENT_RAILS = [
  'ACH',
  'WIRE',
  'SEPA',
  'FPS',
  'CHAIN_NATIVE',
  'STABLECOIN_SIM',
  'INTERNAL_LEDGER',
] as const;

export type SettlementRailId = (typeof SETTLEMENT_RAILS)[number];

export const RECOVERY_APPROVAL_ROLES = [
  'OPERATIONS_ANALYST',
  'SETTLEMENT_CONTROLLER',
  'TREASURY_OFFICER',
  'COMPLIANCE_OFFICER',
  'SECURITY_INCIDENT_COMMANDER',
] as const;

export type RecoveryApprovalRole = (typeof RECOVERY_APPROVAL_ROLES)[number];

const ALLOWED_TRANSITIONS: Readonly<Record<SettlementRecoveryState, readonly SettlementRecoveryState[]>> =
  Object.freeze({
    EXCEPTION_DETECTED: ['INVESTIGATION_PENDING', 'ESCALATED'],
    INVESTIGATION_PENDING: [
      'STATUS_QUERY_PENDING',
      'SAFE_RETRY_ELIGIBLE',
      'COMPENSATION_REQUIRED',
      'ESCALATED',
      'RESOLVED',
    ],
    STATUS_QUERY_PENDING: [
      'EXTERNAL_RESULT_CONFIRMED',
      'SAFE_RETRY_ELIGIBLE',
      'COMPENSATION_REQUIRED',
      'ESCALATED',
    ],
    EXTERNAL_RESULT_CONFIRMED: ['RESOLVED', 'COMPENSATION_REQUIRED', 'SAFE_RETRY_ELIGIBLE'],
    SAFE_RETRY_ELIGIBLE: ['STATUS_QUERY_PENDING', 'RECOVERY_EXECUTING', 'COMPENSATION_REQUIRED', 'ESCALATED'],
    COMPENSATION_REQUIRED: ['APPROVAL_PENDING', 'ESCALATED'],
    APPROVAL_PENDING: ['RECOVERY_EXECUTING', 'ESCALATED'],
    RECOVERY_EXECUTING: ['RESOLVED', 'ESCALATED', 'COMPENSATION_REQUIRED'],
    RESOLVED: [],
    ESCALATED: ['INVESTIGATION_PENDING', 'APPROVAL_PENDING', 'STATUS_QUERY_PENDING'],
  });

export function canTransitionRecoveryState(
  from: SettlementRecoveryState,
  to: SettlementRecoveryState,
): boolean {
  if (from === to) {
    return true;
  }
  return (ALLOWED_TRANSITIONS[from] as readonly string[]).includes(to);
}

export function assertRecoveryTransition(from: SettlementRecoveryState, to: SettlementRecoveryState): void {
  if (!canTransitionRecoveryState(from, to)) {
    throw new Error(`illegal settlement recovery transition ${from} → ${to}`);
  }
}

export function requiresProviderQueryBeforeMutation(classification: SettlementFailureClassification): boolean {
  switch (classification) {
    case 'PROVIDER_TIMEOUT':
    case 'UNKNOWN_PROVIDER_RESULT':
    case 'NETWORK_PARTITION':
    case 'INSTITUTIONAL_OUTAGE':
    case 'RECONCILIATION_MISMATCH':
    case 'CONFLICTING_SETTLEMENT_EVIDENCE':
      return true;
    default:
      return false;
  }
}

export function defaultRetryEligibility(classification: SettlementFailureClassification): boolean {
  switch (classification) {
    case 'REJECTED_TRANSACTION':
    case 'EXPIRED_AUTHORIZATION':
    case 'INVALID_OR_EXPIRED_RESERVATION':
    case 'INSUFFICIENT_LIQUIDITY':
    case 'DUPLICATE_INSTRUCTION':
    case 'SECURITY_INCIDENT':
    case 'SETTLEMENT_FINALITY_REVERSAL':
    case 'EXTERNAL_CHAIN_REORGANIZATION':
      return false;
    default:
      return true;
  }
}

export function defaultCompensationEligibility(classification: SettlementFailureClassification): boolean {
  switch (classification) {
    case 'PARTIAL_SETTLEMENT':
    case 'RECONCILIATION_MISMATCH':
    case 'CONFLICTING_SETTLEMENT_EVIDENCE':
    case 'SETTLEMENT_FINALITY_REVERSAL':
    case 'COUNTERPARTY_FAILURE':
    case 'SECURITY_INCIDENT':
      return true;
    default:
      return false;
  }
}