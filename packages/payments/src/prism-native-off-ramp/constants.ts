import { asUtcInstant } from '../../../domain/src/time.ts';

export const PRISM_NATIVE_OFF_RAMP_SCHEMA = 'sunrey.sff3.prism.native-off-ramp.v1' as const;
export const PRISM_NATIVE_OFF_RAMP_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-native-asset-fiat-off-ramp',
  reference: 'SFF3-025',
  environment: 'simulation' as const,
  productionActive: false,
  liveConnectivityEnabled: false,
  mayActivateLiveProviders: false,
  mayPostLedger: false,
  mayMintNativeAssets: false,
  mayBurnNativeAssetsOnSale: false,
  fixedRedemptionObligation: false,
  directStablecoinCustomerPayoutEnabled: false,
});

export const OFF_RAMP_POLICY_VERSION = 'prism.native-off-ramp.policy.v1' as const;
export const SIM_OFF_RAMP_NOW = asUtcInstant('2026-11-29T12:00:00.000Z');