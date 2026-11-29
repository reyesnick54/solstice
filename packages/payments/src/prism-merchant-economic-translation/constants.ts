/** SFF3-031 — PRISM Merchant Economic Translation Layer (simulation). */

export const PRISM_METL_CAPABILITY_ID = 'sunrey-prism-merchant-economic-translation' as const;
export const PRISM_METL_SCHEMA_VERSION = 'sunrey.sff3.prism.merchant-economic-translation.v1' as const;

export const PRISM_METL_CAPABILITY = Object.freeze({
  capabilityId: PRISM_METL_CAPABILITY_ID,
  schemaVersion: PRISM_METL_SCHEMA_VERSION,
  environment: 'simulation' as const,
  productionActivated: false,
  liveConnectivityEnabled: false,
  mayPostLedger: false,
  mayIssueExecutionAuthority: false,
  mayActivateLiveProviders: false,
  mayEnterNativeExchangeState: false,
});

export const PRISM_METL_POSTURE = Object.freeze({
  accessV1EconomicsUnchanged: true,
  tokenConversionContributionAtLaunch: 0n,
  nativeAssetFundingRequiresSeparateGate: true,
  externalStablecoinOutsideNativeExchange: true,
  heliosMayAuthorizePurchases: false,
});

export const METL_MERCHANT_REGISTRY_SCHEMA = 'prism.merchant-registry-entry.v1' as const;
export const METL_MERCHANT_OFFER_SCHEMA = 'prism.merchant-economic-offer.v1' as const;
export const METL_PAYMENT_INTENT_SCHEMA = 'prism.merchant-payment-intent.v1' as const;
export const METL_FUNDING_COMPOSITION_SCHEMA = 'prism.merchant-funding-composition.v1' as const;
export const METL_SETTLEMENT_CERTIFICATE_SCHEMA = 'prism.merchant-settlement-certificate.v1' as const;

export const METL_NATIVE_ASSET_FUNDING_GATE_REF = 'capability:prism:native-asset-funded-purchase:v0' as const;

export const METL_EVIDENCE_KIND = 'PRISM_MERCHANT_ECONOMIC_TRANSLATION' as const;