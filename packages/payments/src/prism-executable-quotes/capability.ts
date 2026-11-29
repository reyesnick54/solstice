/** SFF3-026 — PRISM Executable Quotation and Liquidity Reservation Protocol. */
export const PRISM_EXECUTABLE_QUOTATIONS_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-executable-quotations',
  chunk: 'SFF3-026',
  schemaVersion: 'sunrey.sff3.prism.executable-quotations.v1',
  environment: 'simulation' as const,
  mayPostLedger: false,
  mayActivateLiveProviders: false,
  mayInventMarketPrices: false,
  mayUsePeveOrHinAsExecutablePrice: false,
  owner: 'packages/payments/src/prism-executable-quotes',
});