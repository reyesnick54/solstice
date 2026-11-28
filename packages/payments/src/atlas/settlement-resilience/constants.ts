/**
 * SFF3-014 — ATLAS institutional settlement exception, recovery, and finality controls.
 * Simulation only. Extends payments ATLAS; not a second ledger or reconciliation engine.
 */

export const ATLAS_SETTLEMENT_RESILIENCE_SCHEMA = 'sunrey.atlas.settlement-resilience.v1' as const;
export const ATLAS_SETTLEMENT_RESILIENCE_CAPABILITY = 'sunrey-atlas-settlement-resilience' as const;

export const ATLAS_SETTLEMENT_RESILIENCE_POSTURE = Object.freeze({
  productionActive: false as const,
  liveConnectivityEnabled: false as const,
  autonomousFinancialResolution: false as const,
  universalExternalRollback: false as const,
  silentHistoryRewrite: false as const,
});

export const SETTLEMENT_EXCEPTION_EVIDENCE_KIND = 'ATLAS_SETTLEMENT_EXCEPTION' as const;
export const SETTLEMENT_RECOVERY_EVIDENCE_KIND = 'ATLAS_SETTLEMENT_RECOVERY' as const;