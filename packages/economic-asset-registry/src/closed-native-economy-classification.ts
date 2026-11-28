/**
 * SFF3-003 monetary asset classification overlay for the economic asset registry.
 * Vocabulary mirrors packages/sunrey-chain/src/closed-native-economy/types.ts.
 * Registration does not authorize minting or native exchange listing.
 */

export const CLOSED_NATIVE_CLASSIFICATION_SCHEMA = 'sunrey.economic-asset.closed-native-overlay.v1' as const;

export const MONETARY_ASSET_CLASSIFICATIONS = [
  'NATIVE_ECONOMIC_ASSET',
  'FIAT_ACCOUNTING_CURRENCY',
  'EXTERNAL_SETTLEMENT_INSTRUMENT',
  'INSTITUTIONAL_DEPOSIT_CLAIM',
  'NON_MONETARY_ECONOMIC_RIGHT',
  'PROHIBITED_EXTERNAL_CRYPTOCURRENCY',
  'UNKNOWN_OR_UNVERIFIED',
] as const;
export type MonetaryAssetClassification = (typeof MONETARY_ASSET_CLASSIFICATIONS)[number];

export type ClosedNativeClassificationOverlay = {
  readonly schema: typeof CLOSED_NATIVE_CLASSIFICATION_SCHEMA;
  readonly classification: MonetaryAssetClassification;
  readonly authorizesIssuance: false;
  readonly authorizesNativeCryptoListing: false;
  readonly preservesNonMonetaryRights: boolean;
};

export function classificationOverlay(classification: MonetaryAssetClassification): ClosedNativeClassificationOverlay {
  const preserves =
    classification === 'NON_MONETARY_ECONOMIC_RIGHT' ||
    classification === 'INSTITUTIONAL_DEPOSIT_CLAIM' ||
    classification === 'FIAT_ACCOUNTING_CURRENCY';
  return Object.freeze({
    schema: CLOSED_NATIVE_CLASSIFICATION_SCHEMA,
    classification,
    authorizesIssuance: false,
    authorizesNativeCryptoListing: false,
    preservesNonMonetaryRights: preserves,
  });
}

export function closedNativeClassificationCatalog(): readonly ClosedNativeClassificationOverlay[] {
  return Object.freeze(MONETARY_ASSET_CLASSIFICATIONS.map((row) => classificationOverlay(row)));
}