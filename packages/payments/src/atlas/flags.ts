/**
 * ATLAS institutional messaging posture. Simulation-only; no live bank connectivity.
 */

export const ATLAS_FRAMEWORK_ID = 'sunrey-atlas-institutional-gateway' as const;
export const ATLAS_FRAMEWORK_VERSION = 'sff3-006/1' as const;

export const ATLAS_POSTURE = Object.freeze({
  productionAuthorized: false as const,
  liveConnectivityEnabled: false as const,
  realBankConnected: false as const,
  claimsUniversalBankCompatibility: false as const,
  claimsFormalIsoCertification: false as const,
  adapterCanPostLedger: false as const,
  adapterCanIssueExecutionAuthority: false as const,
});