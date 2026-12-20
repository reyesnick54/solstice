import type { NativeAssetId } from './assets.ts';
import { descriptorRegistryDisplayName } from '../skyrey/registry.ts';

export type NativeAssetNetworkClass = 'DEVELOPMENT' | 'SIMULATION' | 'TESTNET' | 'MAINNET';

const TEST_BALANCE_LABELS: Readonly<Record<NativeAssetId, string>> = Object.freeze({
  SUNREY_COIN: 'test SunRey',
  MOONREY_COIN: 'test MoonRey',
  SKYREY_COIN: 'test SkyRey',
});

export function nativeAssetBalanceDisplayLabel(
  assetId: NativeAssetId,
  networkClass: NativeAssetNetworkClass,
): string {
  if (networkClass === 'MAINNET') {
    return descriptorRegistryDisplayName(assetId);
  }
  return TEST_BALANCE_LABELS[assetId];
}