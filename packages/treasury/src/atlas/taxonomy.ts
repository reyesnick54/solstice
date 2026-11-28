/** SFF3-007 ATLAS Cryptographic Ledger Twin — account-state classifications. */
export const ACCOUNT_STATE_CLASSIFICATIONS = [
  'UNVERIFIED',
  'VERIFIED',
  'STALE',
  'INCOMPLETE',
  'CONFLICTED',
  'RECONCILIATION_PENDING',
  'RESTRICTED',
  'UNAVAILABLE',
] as const;
export type AccountStateClassification = (typeof ACCOUNT_STATE_CLASSIFICATIONS)[number];

export const ATTESTATION_STATUSES = [
  'PENDING',
  'AUTHENTICATED',
  'REJECTED',
  'UNKNOWN',
] as const;
export type AttestationStatus = (typeof ATTESTATION_STATUSES)[number];

export const RECONCILIATION_STATUSES = [
  'NOT_STARTED',
  'MATCHED',
  'PENDING',
  'MISMATCH',
  'SNAPSHOT_REQUIRED',
] as const;
export type AtlasReconciliationStatus = (typeof RECONCILIATION_STATUSES)[number];

export const SEQUENCE_ASSURANCE_LEVELS = [
  'RELIABLE_SEQUENCE',
  'WEAK_SEQUENCE',
  'SNAPSHOT_ONLY',
] as const;
export type SequenceAssuranceLevel = (typeof SEQUENCE_ASSURANCE_LEVELS)[number];

export const SEQUENCE_ANOMALY_KINDS = [
  'MISSING_EVENT',
  'OUT_OF_ORDER',
  'DUPLICATE',
  'CONFLICTING_OBSERVATION',
  'STALE_ACCOUNT',
  'UNEXPECTED_BALANCE_CHANGE',
  'UNSUPPORTED_CURRENCY',
] as const;
export type SequenceAnomalyKind = (typeof SEQUENCE_ANOMALY_KINDS)[number];

export const ATLAS_CLT_POLICY_VERSION = 'atlas-clt-policy-v1' as const;
export const ATLAS_CLT_SCHEMA_VERSION = 'atlas.clt.v1' as const;

export const SUPPORTED_INSTITUTIONAL_CURRENCIES = ['USD', 'EUR', 'GBP', 'AED', 'SAR'] as const;