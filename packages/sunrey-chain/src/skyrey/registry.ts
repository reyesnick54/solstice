import { NATIVE_ASSET_TICKER_STATUS, type NativeAssetId } from '../protocol/assets.ts';
import { SKYREY_COIN_DISPLAY, SKYREY_COIN_ID, SKYREY_EMIT_EPOCH_POLICY } from './constants.ts';

export const PROTOCOL_NATIVE_ASSET_IDS: readonly NativeAssetId[] = Object.freeze([
  'SUNREY_COIN',
  'MOONREY_COIN',
  SKYREY_COIN_ID,
]);

export type RpcNativeAssetListItem = {
  readonly id: NativeAssetId;
  readonly displayName: string;
  readonly tickerStatus: typeof NATIVE_ASSET_TICKER_STATUS;
  readonly issuancePolicyReference?: string;
};

export function rpcNativeAssetCatalog(): readonly RpcNativeAssetListItem[] {
  return Object.freeze([
    Object.freeze({
      id: 'SUNREY_COIN',
      displayName: 'SunRey Coin',
      tickerStatus: NATIVE_ASSET_TICKER_STATUS,
    }),
    Object.freeze({
      id: 'MOONREY_COIN',
      displayName: 'MoonRey Coin',
      tickerStatus: NATIVE_ASSET_TICKER_STATUS,
    }),
    Object.freeze({
      id: SKYREY_COIN_ID,
      displayName: SKYREY_COIN_DISPLAY,
      tickerStatus: NATIVE_ASSET_TICKER_STATUS,
      issuancePolicyReference: SKYREY_EMIT_EPOCH_POLICY,
    }),
  ]);
}

export function isRegisteredNativeAssetId(assetId: string): assetId is NativeAssetId {
  return (PROTOCOL_NATIVE_ASSET_IDS as readonly string[]).includes(assetId);
}

export function descriptorRegistryDisplayName(assetId: NativeAssetId): string {
  const row = rpcNativeAssetCatalog().find((item) => item.id === assetId);
  if (!row) {
    throw new TypeError(`unknown native asset: ${assetId}`);
  }
  return row.displayName;
}

export function descriptorRegistryPrecision(assetId: NativeAssetId): 6 {
  return 6;
}