import type { NetworkClass } from '../wallet/types.ts';
import { descriptorRegistryDisplayName } from '../skyrey/registry.ts';
import type { NativeAssetId } from './assets.ts';

export type NativeAssetNetworkClass = NetworkClass;

const TEST_BALANCE_LABELS: Readonly<Record<NativeAssetId, string>> = Object.freeze({
  SUNREY_COIN: 'test SunRey',
  MOONREY_COIN: 'test MoonRey',
  SKYREY_COIN: 'test SkyRey',
});

export function nativeAssetBalanceDisplayLabel(
  assetId: NativeAssetId,
  networkClass: NativeAssetNetworkClass,
): string {
  if (networkClass === 'RESERVED_PRODUCTION') {
    return descriptorRegistryDisplayName(assetId);
  }
  return TEST_BALANCE_LABELS[assetId];
}