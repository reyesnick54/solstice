/** SFF3-032 — PRISM integrated international payments (simulation). */

export const PRISM_INTERNATIONAL_PAYMENTS_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-international-payments',
  schemaVersion: 'sunrey.sff3.prism.international-payments.v1',
  environment: 'simulation' as const,
  productionActivated: false,
  liveConnectivityEnabled: false,
  mayPostLedger: false,
  mayIssueExecutionAuthority: false,
  mayActivateLiveProviders: false,
  mayHoldNativeStablecoin: false,
});

export const PRISM_INTERNATIONAL_PAYMENTS_POSTURE = Object.freeze({
  productionActive: false,
  liveConnectivityEnabled: false,
  heliosGrantsExecutionAuthority: false,
  externalStablecoinIsNativeLedger: false,
  fabricationOfGuaranteedQuotes: false,
});

export const INTERNATIONAL_CORRIDOR_REGISTRY_SCHEMA = 'prism.international-corridor-registry.v1' as const;
export const INTERNATIONAL_PAYMENT_INTENT_SCHEMA = 'prism.international-payment-intent.v1' as const;
export const INTERNATIONAL_FX_EXECUTION_PLAN_SCHEMA = 'prism.international-fx-execution-plan.v1' as const;
export const INTERNATIONAL_PAYMENT_ORCHESTRATION_SCHEMA = 'prism.international-payment-orchestration.v1' as const;

export const INTERNATIONAL_PAYMENT_EVIDENCE_KIND = 'PRISM_INTERNATIONAL_PAYMENT_DECISION' as const;