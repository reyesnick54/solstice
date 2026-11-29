export const SFF3_058_REFERENCE = 'SFF3-058' as const;

export const SFF3_RESILIENCE_DISASTER_RECOVERY_CAPABILITY = Object.freeze({
  reference: SFF3_058_REFERENCE,
  capabilityId: 'sunrey-sff3-resilience-disaster-recovery',
  productionActivated: false,
  mayFlipLiveFlags: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  chaosRequiresSimulation: true,
  claimsZeroDataLoss: false,
  claimsGeographicHa: false,
  nexusBackupMustNotCentralizePlaintext: true,
});

export const SFF3_RESILIENCE_POSTURE = Object.freeze({
  liveConnectivityForbidden: true,
  blindExternalRetryForbidden: true,
  autonomousFinancialResolutionForbidden: true,
  aiModelRequiredForSettlementForbidden: true,
});

export const AUTHORIZED_CHAOS_ENVIRONMENTS = Object.freeze([
  'LOCAL',
  'TEST',
  'SANDBOX',
  'STAGING',
  'PREPRODUCTION',
] as const);

export type AuthorizedChaosEnvironment = (typeof AUTHORIZED_CHAOS_ENVIRONMENTS)[number];