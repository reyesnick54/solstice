import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../../../config/src/flags.ts';

export const PRISM_SFF3_033_REFERENCE = 'SFF3-033' as const;

export const PRISM_INFRASTRUCTURE_RC_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-infrastructure-release-candidate',
  schemaVersion: 'sunrey.prism.infrastructure-rc.v1',
  reference: PRISM_SFF3_033_REFERENCE,
  family: 'PRISM' as const,
  environment: ENVIRONMENT,
  mayPostLedger: false,
  mayIssueExecutionAuthority: false,
  mayMintNativeAssets: false,
  mayFreezeForPriceSupport: false,
  mayReverseIrreversibleChainTransfer: false,
  liveConnectivityEnabled: LIVE_PAYMENTS_ENABLED,
  productionActivated: false,
  extendsOwners: Object.freeze([
    'packages/payments/src/prism',
    'packages/payments/src/prism-universal-rail',
    'packages/payments/src/prism-external-stablecoin-settlement',
    'packages/payments/src/prism-economic-settlement-capsule',
    'packages/payments/src/prism-cross-rail-settlement',
    'packages/payments/src/prism-native-custody-settlement',
    'packages/payments/src/prism/treasury-exposure',
    'packages/payments/src/atlas/settlement-resilience',
    'packages/treasury/src/atlas',
  ]),
});

export const PRISM_INFRASTRUCTURE_RC_POSTURE = Object.freeze({
  simulationOnly: ENVIRONMENT === 'simulation',
  livePaymentsEnabled: LIVE_PAYMENTS_ENABLED,
  productionActivated: false,
  providerAckIsLedgerAuthority: false,
  blockchainTransferReversible: false,
  arbitraryWithdrawalFreezeForbidden: true,
});