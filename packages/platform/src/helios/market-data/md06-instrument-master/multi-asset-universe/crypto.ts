/**
 * CRYPTO universe group — core assets plus top-N by venue liquidity (injectable; no live network in tests).
 */

import {
  HELIOS_CRYPTO_CORE_ASSETS,
  HELIOS_CRYPTO_UNIVERSE_SIZE,
  type HeliosCryptoCoreAsset,
} from './taxonomy.ts';
import type { HeliosUniverseStaticEntrySeed } from './constituents.ts';
import { buildHeliosUniverseCryptoInstrumentId } from './instrument-id.ts';

const CRYPTO_SEED_DEFAULTS = Object.freeze({
  group: 'CRYPTO' as const,
  executionVenue: 'KRAKEN' as const,
  sessionCalendarId: 'cal_crypto_24_7' as const,
  assetClass: 'crypto_spot' as const,
  venueMic: 'KRAKEN',
  venueDisplayName: 'Kraken Spot',
  minimumOrderSizeUnits: 10_000n,
  quantityScale: 8,
  tickSizeMinor: 1n,
  tickSizeScale: 2,
  liquidityFloorUsdMinor: 10_000_000_00n,
  priceScale: 2,
});

function cryptoSeed(baseAsset: string, liquidityFloorUsdMinor?: bigint): HeliosUniverseStaticEntrySeed {
  return Object.freeze({
    ...CRYPTO_SEED_DEFAULTS,
    symbol: `${baseAsset}USD`,
    venueMic: CRYPTO_SEED_DEFAULTS.venueMic,
    liquidityFloorUsdMinor: liquidityFloorUsdMinor ?? CRYPTO_SEED_DEFAULTS.liquidityFloorUsdMinor,
  });
}

export function resolveCryptoUniverseAssets(
  venueLiquidityRank: readonly string[],
): readonly string[] {
  const selected: string[] = [...HELIOS_CRYPTO_CORE_ASSETS];
  const seen = new Set<string>(selected);
  for (const symbol of venueLiquidityRank) {
    const normalized = symbol.toUpperCase();
    if (seen.has(normalized)) continue;
    selected.push(normalized);
    seen.add(normalized);
    if (selected.length >= HELIOS_CRYPTO_UNIVERSE_SIZE) break;
  }
  return Object.freeze(selected.slice(0, HELIOS_CRYPTO_UNIVERSE_SIZE));
}

export function cryptoUniverseSeeds(venueLiquidityRank: readonly string[]): readonly HeliosUniverseStaticEntrySeed[] {
  return Object.freeze(resolveCryptoUniverseAssets(venueLiquidityRank).map((base) => cryptoSeed(base)));
}

export function instrumentIdForCryptoSeed(seed: HeliosUniverseStaticEntrySeed): string {
  const base = seed.symbol.replace(/USD$/i, '');
  return buildHeliosUniverseCryptoInstrumentId({ baseAsset: base, quoteAsset: 'USD' });
}

export function isHeliosCryptoCoreAsset(symbol: string): symbol is HeliosCryptoCoreAsset {
  return (HELIOS_CRYPTO_CORE_ASSETS as readonly string[]).includes(symbol.toUpperCase());
}