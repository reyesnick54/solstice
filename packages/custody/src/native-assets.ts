/**
 * Canonical native assets for custody.
 *
 * Reuses SunRey Chain NativeAssetId. Do not invent lowercase
 * duplicates such as sunrey_coin / moonrey_coin.
 */

export const NATIVE_CUSTODY_ASSET_IDS = ['SUNREY_COIN', 'MOONREY_COIN', 'SKYREY_COIN'] as const;
export type NativeCustodyAssetId = (typeof NATIVE_CUSTODY_ASSET_IDS)[number];

export function isNativeCustodyAssetId(value: string): value is NativeCustodyAssetId {
  return (NATIVE_CUSTODY_ASSET_IDS as readonly string[]).includes(value);
}

export function assertNativeCustodyAssetId(value: string): NativeCustodyAssetId {
  if (!isNativeCustodyAssetId(value)) {
    throw new Error(`unsupported native custody asset: ${value}`);
  }
  return value;
}

export function ownerAssetPositionKey(ownerId: string, assetId: string): string {
  return `${ownerId}\0${assetId}`;
}

export function addressAssetAttributionKey(address: string, assetId: NativeCustodyAssetId): string {
  return `${address}\0${assetId}`;
}
