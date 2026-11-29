import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../../../config/src/flags.ts';

export const ATLAS_PRISM_SFF3_049_REFERENCE = 'SFF3-049' as const;

export const ATLAS_PRISM_INTEGRATION_RC_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-atlas-prism-institutional-release-candidate',
  schemaVersion: 'sunrey.atlas-prism.institutional-rc.v1',
  reference: ATLAS_PRISM_SFF3_049_REFERENCE,
  families: Object.freeze(['ATLAS', 'PRISM'] as const),
  environment: ENVIRONMENT,
  mayPostLedger: false,
  mayIssueExecutionAuthority: false,
  mayMintNativeAssets: false,
  liveConnectivityEnabled: LIVE_PAYMENTS_ENABLED,
  productionActivated: false,
  extendsOwners: Object.freeze([
    'packages/treasury/src/atlas/release-candidate',
    'packages/sunrey-chain/src/atlas',
    'packages/payments/src/prism-infrastructure-release-candidate',
    'packages/payments/src/prism-universal-rail',
    'packages/payments/src/prism-economic-settlement-capsule',
    'packages/payments/src/prism-route-optimizer',
    'packages/payments/src/prism-native-asset-onramp',
    'packages/payments/src/atlas/settlement-resilience',
    'packages/sovereign-financial-fabric',
  ]),
});

export const ATLAS_PRISM_INTEGRATION_POSTURE = Object.freeze({
  simulationOnly: ENVIRONMENT === 'simulation',
  unifiedSettlementOrchestration: true,
  duplicateRecoveryWorkersForbidden: true,
  externalStablecoinOutsideNativeExchange: true,
  ledgerTwinNotBalanceAuthority: true,
  productionActivated: false,
});

export const UNIFIED_FINALITY_PHASES = Object.freeze([
  'ACCEPTED_PAYMENT_INSTRUCTION',
  'FUNDS_RESERVATION',
  'PROVIDER_ACKNOWLEDGEMENT',
  'PROVISIONAL_SETTLEMENT',
  'EXTERNAL_BLOCKCHAIN_FINALITY',
  'FIAT_SETTLEMENT',
  'NATIVE_ASSET_DELIVERY',
  'RECONCILIATION',
  'REFUND_OR_RETURN',
  'DISPUTED_SETTLEMENT',
] as const);

export type UnifiedFinalityPhase = (typeof UNIFIED_FINALITY_PHASES)[number];