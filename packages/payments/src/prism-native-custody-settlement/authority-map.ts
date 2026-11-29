/**
 * Explicit authority map — each layer has a single counting authority.
 * Cross-layer views must reconcile; nothing may be summed twice.
 */

export const NATIVE_ASSET_AUTHORITY_LAYERS = [
  'NATIVE_BLOCKCHAIN_BALANCE',
  'CUSTODIAL_CUSTOMER_ENTITLEMENT',
  'CUSTODY_CONTROLLED_ON_CHAIN',
  'EXCHANGE_ORDER_RESERVATION',
  'FIAT_CUSTOMER_BALANCE',
  'FIAT_SETTLEMENT_ACCOUNT',
  'CORPORATE_TREASURY',
  'MARKET_MAKER_INVENTORY',
] as const;

export type NativeAssetAuthorityLayer = (typeof NATIVE_ASSET_AUTHORITY_LAYERS)[number];

export type AuthorityLayerBalance = {
  readonly layer: NativeAssetAuthorityLayer;
  readonly assetId: string;
  readonly quantityScaled: bigint;
  readonly ownerRef: string;
  readonly segregated: boolean;
};

export type AuthorityMapSnapshot = {
  readonly schema: 'sunrey.prism.native-authority-map.v1';
  readonly capturedAt: string;
  readonly layers: readonly AuthorityLayerBalance[];
};

export type DoubleCountViolation = {
  readonly assetId: string;
  readonly layerA: NativeAssetAuthorityLayer;
  readonly layerB: NativeAssetAuthorityLayer;
  readonly reason: string;
};

const FORBIDDEN_DOUBLE_COUNT_PAIRS: readonly [NativeAssetAuthorityLayer, NativeAssetAuthorityLayer][] =
  Object.freeze([
    ['NATIVE_BLOCKCHAIN_BALANCE', 'CUSTODIAL_CUSTOMER_ENTITLEMENT'],
    ['CUSTODIAL_CUSTOMER_ENTITLEMENT', 'EXCHANGE_ORDER_RESERVATION'],
    ['CORPORATE_TREASURY', 'CUSTODIAL_CUSTOMER_ENTITLEMENT'],
    ['MARKET_MAKER_INVENTORY', 'CUSTODIAL_CUSTOMER_ENTITLEMENT'],
  ]);

export function detectDoubleCountViolations(snapshot: AuthorityMapSnapshot): readonly DoubleCountViolation[] {
  const byOwnerAsset = new Map<string, AuthorityLayerBalance[]>();
  for (const row of snapshot.layers) {
    const key = `${row.ownerRef}\0${row.assetId}`;
    const list = byOwnerAsset.get(key) ?? [];
    list.push(row);
    byOwnerAsset.set(key, list);
  }
  const violations: DoubleCountViolation[] = [];
  for (const rows of byOwnerAsset.values()) {
    if (rows.length < 2) {
      continue;
    }
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        const a = rows[i]!;
        const b = rows[j]!;
        const forbidden = FORBIDDEN_DOUBLE_COUNT_PAIRS.some(
          ([x, y]) =>
            (a.layer === x && b.layer === y) || (a.layer === y && b.layer === x),
        );
        if (forbidden && a.quantityScaled > 0n && b.quantityScaled > 0n) {
          violations.push(
            Object.freeze({
              assetId: a.assetId,
              layerA: a.layer,
              layerB: b.layer,
              reason: 'same_owner_asset_counted_in_both_layers',
            }),
          );
        }
      }
    }
  }
  return Object.freeze(violations);
}

export function assertCustomerAssetsSegregated(snapshot: AuthorityMapSnapshot): boolean {
  const customerEntitlements = snapshot.layers.filter((l) => l.layer === 'CUSTODIAL_CUSTOMER_ENTITLEMENT');
  const treasury = snapshot.layers.filter(
    (l) => l.layer === 'CORPORATE_TREASURY' || l.layer === 'MARKET_MAKER_INVENTORY',
  );
  for (const ent of customerEntitlements) {
    for (const tre of treasury) {
      if (ent.ownerRef === tre.ownerRef && ent.assetId === tre.assetId) {
        return false;
      }
    }
  }
  return true;
}