/**
 * PRISM — Payment Rail Integration for Settlement Metadata.
 * External stablecoins remain outside native cryptocurrency trading state.
 */

export const PRISM_ARCHITECTURE_SCHEMA = 'sunrey.prism.settlement-boundary.v1' as const;
export const PRISM_CAPABILITY = 'payments-prism-external-settlement' as const;

export type PrismSettlementBoundary = {
  readonly schema: typeof PRISM_ARCHITECTURE_SCHEMA;
  readonly nativeStablecoinIssuance: false;
  readonly nativeCryptoTrading: false;
  readonly providerAuthoritative: true;
  readonly altersNativeSupply: false;
};