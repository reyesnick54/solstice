export const PRISM_SFF3_030_REFERENCE = 'SFF3-030' as const;

export const PRISM_TREASURY_LIQUIDITY_STRESS_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-treasury-liquidity-stress',
  schemaVersion: 'sunrey.prism.treasury-exposure.v1',
  reference: PRISM_SFF3_030_REFERENCE,
  family: 'PRISM' as const,
  environment: 'simulation' as const,
  mayPostJournal: false,
  mayMoveFunds: false,
  mayMintNativeAssets: false,
  mayFreezeCustomerWithdrawals: false,
  mayImposeGuaranteedBacking: false,
  heliosMayExecuteMitigations: false,
  extendsOwners: Object.freeze([
    'packages/payments/src/prism',
    'packages/payments/src/prism-universal-rail',
    'packages/treasury/src/atlas',
    'packages/platform/src/helios/institutional-treasury',
    'packages/risk',
  ]),
});

export const NATIVE_LIQUIDITY_COVERAGE_DISCLAIMER = Object.freeze({
  notBankLcr: true,
  notTokenBackingProof: true,
  engineeringMetricOnly: true,
  narrative:
    'Native Liquidity Coverage is an internal executable-liquidity engineering metric. It is not a regulatory liquidity coverage ratio and does not prove fiat backing or guaranteed redemption for SunRey Coin or MoonRey Coin.',
});

export const FIAT_SETTLEMENT_COVERAGE_DISCLAIMER = Object.freeze({
  segregatesCustomerObligations: true,
  narrative:
    'Fiat Settlement Coverage evaluates eligible corporate settlement funds against modeled obligations. Customer segregated obligations are reported separately and are not treated as corporate treasury capital.',
});