/** SFF3-028 — PRISM cross-rail settlement and verified funding finality (simulation). */

export const PRISM_CROSS_RAIL_SETTLEMENT_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-cross-rail-settlement',
  schemaVersion: 'sunrey.sff3.prism.cross-rail-settlement.v1',
  environment: 'simulation' as const,
  productionActivated: false,
  liveConnectivityEnabled: false,
  mayPostLedger: false,
  mayIssueExecutionAuthority: false,
  mayActivateLiveProviders: false,
  claimsUniversalAtomicityAcrossRails: false,
});

export const PRISM_CROSS_RAIL_SETTLEMENT_POSTURE = Object.freeze({
  productionActive: false,
  liveConnectivityEnabled: false,
  providerAckIsLedgerAuthority: false,
  assumesProviderGuaranteeWithoutEvidence: false,
  collapsesFinalityClassifications: false,
});

export const RAIL_FINALITY_PROFILE_SCHEMA = 'prism.rail-finality-profile.v1' as const;
export const FUNDING_FINALITY_EVIDENCE_SCHEMA = 'prism.funding-finality-evidence.v1' as const;
export const CROSS_RAIL_ORCHESTRATION_SCHEMA = 'prism.cross-rail-orchestration.v1' as const;

export const CROSS_RAIL_SETTLEMENT_EVIDENCE_KIND =
  'PRISM_CROSS_RAIL_SETTLEMENT_DECISION' as const;
export const CROSS_RAIL_FUNDING_EVIDENCE_KIND = 'PRISM_FUNDING_FINALITY_EVIDENCE' as const;