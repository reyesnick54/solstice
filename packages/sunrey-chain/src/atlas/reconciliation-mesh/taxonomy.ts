/**
 * SFF3-013 — ATLAS Continuous Institutional Reconciliation Mesh taxonomies.
 */

export const RECONCILIATION_CLASSIFICATIONS = [
  'MATCHED',
  'PENDING_EXPECTED_SETTLEMENT',
  'MISSING_INTERNAL_RECORD',
  'MISSING_EXTERNAL_RECORD',
  'AMOUNT_MISMATCH',
  'CURRENCY_MISMATCH',
  'DUPLICATE_RECORD',
  'UNEXPECTED_TRANSACTION',
  'FINALITY_MISMATCH',
  'DISPUTED',
  'MANUAL_REVIEW_REQUIRED',
] as const;
export type ReconciliationClassification = (typeof RECONCILIATION_CLASSIFICATIONS)[number];

export const RECONCILIATION_SOURCE_SYSTEMS = [
  'UNIVERSAL_LEDGER',
  'BANK_STATEMENT',
  'PAYMENT_PROVIDER',
  'PAYMENT_INSTRUCTION',
  'SETTLEMENT_INSTRUCTION',
  'CUSTODY',
  'EXCHANGE_SETTLEMENT',
  'NATIVE_BLOCKCHAIN',
  'WALLET_ACTIVITY',
  'FX_QUOTE',
  'FX_EXECUTION',
  'SETTLEMENT_CERTIFICATE',
  'SUPPORTING_EVIDENCE',
] as const;
export type ReconciliationSourceSystem = (typeof RECONCILIATION_SOURCE_SYSTEMS)[number];

export const RECONCILIATION_RUN_MODES = ['INCREMENTAL', 'FULL'] as const;
export type ReconciliationRunMode = (typeof RECONCILIATION_RUN_MODES)[number];

export const DISCREPANCY_SEVERITIES = ['INFORMATIONAL', 'LOW', 'MEDIUM', 'HIGH', 'MATERIAL'] as const;
export type DiscrepancySeverity = (typeof DISCREPANCY_SEVERITIES)[number];

export const DISCREPANCY_RESOLUTION_STATUSES = [
  'OPEN',
  'ASSIGNED',
  'INVESTIGATING',
  'PENDING_CORRECTION',
  'RESOLVED',
  'DISPUTED',
  'ESCALATED',
] as const;
export type DiscrepancyResolutionStatus = (typeof DISCREPANCY_RESOLUTION_STATUSES)[number];

export const MATCH_CONFIDENCE_LEVELS = ['AUTHORITATIVE', 'DETERMINISTIC', 'PROBABILISTIC'] as const;
export type MatchConfidenceLevel = (typeof MATCH_CONFIDENCE_LEVELS)[number];

export const INSTITUTIONAL_SUSPENSION_SCOPES = ['SETTLEMENT_ROUTE', 'ACCOUNT', 'CURRENCY_CORRIDOR'] as const;
export type InstitutionalSuspensionScope = (typeof INSTITUTIONAL_SUSPENSION_SCOPES)[number];

/** Documented multi-source reconciliation lanes (matching is pairwise per run). */
export const RECONCILIATION_SOURCE_PAIRS = Object.freeze([
  { left: 'UNIVERSAL_LEDGER', right: 'BANK_STATEMENT', lane: 'bank_statement_to_sunrey_ledger' },
  { left: 'PAYMENT_PROVIDER', right: 'PAYMENT_INSTRUCTION', lane: 'provider_transaction_to_payment_instruction' },
  { left: 'UNIVERSAL_LEDGER', right: 'SETTLEMENT_INSTRUCTION', lane: 'ledger_posting_to_settlement_instruction' },
  { left: 'CUSTODY', right: 'EXCHANGE_SETTLEMENT', lane: 'custody_record_to_exchange_settlement' },
  { left: 'NATIVE_BLOCKCHAIN', right: 'WALLET_ACTIVITY', lane: 'native_blockchain_transaction_to_wallet_activity' },
  { left: 'FX_QUOTE', right: 'FX_EXECUTION', lane: 'fx_quote_to_executed_conversion' },
  { left: 'SETTLEMENT_CERTIFICATE', right: 'SUPPORTING_EVIDENCE', lane: 'settlement_certificate_to_supporting_evidence' },
] as const);