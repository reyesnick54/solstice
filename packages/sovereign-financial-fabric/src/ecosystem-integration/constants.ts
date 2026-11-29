export const SFF3_053_REFERENCE = 'SFF3-053' as const;

export const SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-sff3-sovereign-economic-ecosystem-integration',
  schemaVersion: 'sunrey.sff3.sovereign-economic-ecosystem-integration.v1',
  family: 'SFF3' as const,
  environment: 'simulation' as const,
  productionActivated: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayBypassKernel: false,
  mayMintNativeAsset: false,
  integratesFamilies: Object.freeze([
    'CHAIN',
    'LEDGER',
    'EXCHANGE',
    'CUSTODY',
    'HIN',
    'VAULT',
    'PEG',
    'EAF',
    'ACCESS',
    'HELIOS',
    'ATLAS',
    'PRISM',
    'NEXUS',
    'KERNEL',
  ] as const),
});

export const SFF3_ECOSYSTEM_INTEGRATION_POSTURE = Object.freeze({
  commercialAgreementCannotGrantInformationAccess: true,
  paymentCannotGrantInformationAccess: true,
  valuationIndicesDistinctFromExchangePrices: true,
  externalStablecoinsOutsideNativeMonetaryState: true,
  accessV1EntitlementRulesImmutable: true,
  heliosRecommendsOnly: true,
  duplicateEconomicClaimForbidden: true,
  eventsCannotMutateFinancialStateWithoutAuthority: true,
  productionActive: false,
});

export const NATIVE_EXCHANGE_ADMITTED_ASSETS = Object.freeze(['SR', 'MR'] as const);

export type NativeExchangeAdmittedAsset = (typeof NATIVE_EXCHANGE_ADMITTED_ASSETS)[number];