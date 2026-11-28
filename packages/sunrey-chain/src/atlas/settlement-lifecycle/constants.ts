/** SFF3-011 — ATLAS multi-domain settlement lifecycle (simulation). */

export const ATLAS_SETTLEMENT_LIFECYCLE_CAPABILITY_ID = 'sunrey-atlas-settlement-lifecycle' as const;

export const SETTLEMENT_INSTRUCTION_SCHEMA_VERSION = 'atlas.settlement-instruction.v1' as const;

export const ATLAS_SETTLEMENT_INSTRUCTION_DOMAIN = 'sunrey.atlas.settlement-instruction.v1' as const;
export const ATLAS_SETTLEMENT_LEG_DOMAIN = 'sunrey.atlas.settlement-leg-evidence.v1' as const;

export const SETTLEMENT_LIFECYCLE_STAGES = Object.freeze([
  'INSTRUCTION_CREATED',
  'AUTHORIZATION_BOUND',
  'RESERVATION_BOUND',
  'EXECUTION_EVIDENCE_SEALED',
  'EXTERNAL_FINALITY_PENDING',
  'LEG_PARTIALLY_SETTLED',
  'FINALITY_OBSERVED',
  'RECONCILIATION_COMPLETE',
  'EXCEPTION_RAISED',
  'INSTRUCTION_SUPERSEDED',
] as const);

export type SettlementLifecycleStage = (typeof SETTLEMENT_LIFECYCLE_STAGES)[number];

export const SETTLEMENT_FINALITY_CLASSIFICATIONS = Object.freeze([
  'PROVISIONAL',
  'PROVIDER_ACKNOWLEDGED',
  'INSTITUTIONALLY_FINAL',
  'RECONCILED_FINAL',
  'DISPUTED',
  'UNKNOWN',
] as const);

export type SettlementFinalityClassification = (typeof SETTLEMENT_FINALITY_CLASSIFICATIONS)[number];