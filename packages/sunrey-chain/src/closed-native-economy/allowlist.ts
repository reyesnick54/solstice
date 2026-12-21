import type { NativeMonetaryAssetId } from '../economics/types.ts';
import { NATIVE_TRADING_ALLOWLIST_IDS, NATIVE_TRADING_SIMULATION_ALIASES, type ProhibitedExternalCryptoSymbol } from './types.ts';

/** Exchange catalog ids that map to protocol-native assets (not external crypto). */
export const EXCHANGE_NATIVE_CATALOG_ASSET_IDS = Object.freeze({
  'asset:sunrey-coin': 'SUNREY_COIN',
  'asset:moonrey-coin': 'MOONREY_COIN',
  'asset:skyrey-coin': 'SKYREY_COIN',
  asset_sunrey_coin_native: 'SUNREY_COIN',
  asset_moonrey_coin_native: 'MOONREY_COIN',
  asset_skyrey_coin_native: 'SKYREY_COIN',
} as const satisfies Readonly<Record<string, NativeMonetaryAssetId>>);

export function normalizeNativeAssetId(assetId: string): NativeMonetaryAssetId | null {
  if (assetId === 'SUNREY_COIN' || assetId === 'MOONREY_COIN' || assetId === 'SKYREY_COIN') {
    return assetId;
  }
  const catalog = EXCHANGE_NATIVE_CATALOG_ASSET_IDS[assetId as keyof typeof EXCHANGE_NATIVE_CATALOG_ASSET_IDS];
  if (catalog) {
    return catalog;
  }
  return resolveNativeAssetFromLabel(assetId);
}

export function isNativeTradingAllowlisted(assetId: string): boolean {
  return normalizeNativeAssetId(assetId) !== null;
}

export function resolveNativeAssetFromLabel(label: string): NativeMonetaryAssetId | null {
  const normalized = label.trim().toUpperCase();
  if (normalized === 'SUNREY_COIN' || normalized === 'SUNREY COIN') {
    return 'SUNREY_COIN';
  }
  if (normalized === 'MOONREY_COIN' || normalized === 'MOONREY COIN') {
    return 'MOONREY_COIN';
  }
  if (normalized === 'SKYREY_COIN' || normalized === 'SKYREY COIN') {
    return 'SKYREY_COIN';
  }
  for (const assetId of NATIVE_TRADING_ALLOWLIST_IDS) {
    if ((NATIVE_TRADING_SIMULATION_ALIASES[assetId] as readonly string[]).includes(normalized)) {
      return assetId;
    }
  }
  return null;
}

export function isProhibitedExternalCryptoSymbol(symbol: string): symbol is ProhibitedExternalCryptoSymbol {
  const normalized = symbol.trim().toUpperCase();
  return normalized === 'BTC' || normalized === 'ETH' || normalized === 'SOL';
}

export function canonicalNativeTradingAllowlist(): readonly NativeMonetaryAssetId[] {
  return NATIVE_TRADING_ALLOWLIST_IDS;
}