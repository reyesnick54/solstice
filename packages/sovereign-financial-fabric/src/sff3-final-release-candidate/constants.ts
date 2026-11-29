import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '@solstice/config';

export const SFF3_060_REFERENCE = 'SFF3-060' as const;

export const SFF3_FINAL_RELEASE_CANDIDATE_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-sff3-final-release-candidate',
  schemaVersion: 'sunrey.sff3.final-release-candidate.v1',
  reference: SFF3_060_REFERENCE,
  program: 'Sovereign Financial Fabric 3.0',
  families: Object.freeze(['ATLAS', 'PRISM', 'NEXUS', 'HELIOS', 'HIN', 'ACCESS'] as const),
  environment: ENVIRONMENT,
  designation: 'SANDBOX_RELEASE_CANDIDATE' as const,
  mayPostLedger: false,
  mayIssueExecutionAuthority: false,
  mayMintNativeAssets: false,
  mayEnableLiveConnectivity: false,
  liveConnectivityEnabled: LIVE_PAYMENTS_ENABLED,
  productionActivated: false,
  mainnetMonetaryActive: false,
  extendsOwners: Object.freeze([
    'packages/sovereign-financial-fabric',
    'packages/payments/src/atlas-prism-institutional-release-candidate',
    'packages/payments/src/prism-infrastructure-release-candidate',
    'packages/treasury/src/atlas/release-candidate',
    'packages/sovereign-financial-fabric/src/nexus/infrastructure-release-candidate',
    'packages/sovereign-financial-fabric/src/nexus/economic-messaging-payment-integration',
    'packages/ledger',
    'packages/kernel',
    'packages/permissions',
    'packages/evidence',
  ]),
});

export const SFF3_FINAL_RC_POSTURE = Object.freeze({
  simulationOnly: ENVIRONMENT === 'simulation',
  closedNativeAssetEconomy: true,
  externalStablecoinOutsideNativeExchange: true,
  messagingCannotMoveMoney: true,
  agentCannotBypassKernel: true,
  productionActivationIndependentlyGoverned: true,
  productionActivated: false,
  qualifiedForSandbox: true,
  qualifiedForProduction: false,
});