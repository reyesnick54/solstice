/**
 * Build immutable universe version snapshots from instrument-master seeds.
 */

import type { UtcInstant } from '@solstice/domain';
import { sha256Hex } from '@solstice/security';

import {
  instrumentIdForUniverseSeed,
  sp100UniverseSeeds,
  STATIC_UNIVERSE_GROUP_SEEDS,
  type HeliosUniverseStaticEntrySeed,
} from './constituents.ts';
import { cryptoUniverseSeeds, instrumentIdForCryptoSeed } from './crypto.ts';
import { HELIOS_MD06_MULTI_ASSET_UNIVERSE_SCHEMA } from './taxonomy.ts';
import type { HeliosMultiAssetUniverseVersionRecord, HeliosUniverseInstrumentConfig } from './types.ts';

function seedToConfig(seed: HeliosUniverseStaticEntrySeed, instrumentId: string): HeliosUniverseInstrumentConfig {
  return Object.freeze({
    instrumentId,
    symbol: seed.symbol,
    group: seed.group,
    executionVenue: seed.executionVenue,
    assetClass: seed.assetClass,
    venueMic: seed.venueMic,
    venueDisplayName: seed.venueDisplayName,
    sessionCalendarId: seed.sessionCalendarId,
    currency: 'USD',
    priceScale: seed.priceScale,
    minimumOrderSizeUnits: seed.minimumOrderSizeUnits,
    quantityScale: seed.quantityScale,
    tickSizeMinor: seed.tickSizeMinor,
    tickSizeScale: seed.tickSizeScale,
    liquidityFloorUsdMinor: seed.liquidityFloorUsdMinor,
  });
}

function canonicalDigestPayload(instruments: readonly HeliosUniverseInstrumentConfig[]): string {
  const rows = instruments.map((row) =>
    JSON.stringify({
      instrumentId: row.instrumentId,
      symbol: row.symbol,
      group: row.group,
      executionVenue: row.executionVenue,
      assetClass: row.assetClass,
      sessionCalendarId: row.sessionCalendarId,
      minimumOrderSizeUnits: row.minimumOrderSizeUnits.toString(),
      tickSizeMinor: row.tickSizeMinor.toString(),
      tickSizeScale: row.tickSizeScale,
      liquidityFloorUsdMinor: row.liquidityFloorUsdMinor.toString(),
    }),
  );
  rows.sort();
  return rows.join('\n');
}

export function digestHeliosUniverseInstruments(instruments: readonly HeliosUniverseInstrumentConfig[]): string {
  return sha256Hex(canonicalDigestPayload(instruments));
}

export function buildHeliosUniverseInstrumentConfigs(input: {
  readonly cryptoVenueLiquidityRank: readonly string[];
}): readonly HeliosUniverseInstrumentConfig[] {
  const seeds: HeliosUniverseStaticEntrySeed[] = [
    ...sp100UniverseSeeds(),
    ...STATIC_UNIVERSE_GROUP_SEEDS.SECTOR_ETF,
    ...STATIC_UNIVERSE_GROUP_SEEDS.BROAD_ETF,
    ...STATIC_UNIVERSE_GROUP_SEEDS.INTERNATIONAL_ETF,
    ...STATIC_UNIVERSE_GROUP_SEEDS.COMMODITY_ETF,
    ...STATIC_UNIVERSE_GROUP_SEEDS.BOND_ETF,
    ...cryptoUniverseSeeds(input.cryptoVenueLiquidityRank),
  ];

  const byId = new Map<string, HeliosUniverseInstrumentConfig>();
  for (const seed of seeds) {
    const instrumentId =
      seed.group === 'CRYPTO' ? instrumentIdForCryptoSeed(seed) : instrumentIdForUniverseSeed(seed);
    if (byId.has(instrumentId)) {
      continue;
    }
    byId.set(instrumentId, seedToConfig(seed, instrumentId));
  }
  return Object.freeze([...byId.values()].sort((a, b) => a.instrumentId.localeCompare(b.instrumentId)));
}

export function buildHeliosMultiAssetUniverseVersion(input: {
  readonly universeVersion: number;
  readonly publishedAt: UtcInstant;
  readonly cryptoVenueLiquidityRank: readonly string[];
}): HeliosMultiAssetUniverseVersionRecord {
  const instruments = buildHeliosUniverseInstrumentConfigs({
    cryptoVenueLiquidityRank: input.cryptoVenueLiquidityRank,
  });
  return Object.freeze({
    schema: HELIOS_MD06_MULTI_ASSET_UNIVERSE_SCHEMA,
    universeVersion: input.universeVersion,
    contentDigest: digestHeliosUniverseInstruments(instruments),
    instruments,
    publishedAt: input.publishedAt,
    sealedForDecisions: false,
    decisionEvidenceRefs: Object.freeze([]),
  });
}

export function instrumentsForUniverseGroup(
  version: HeliosMultiAssetUniverseVersionRecord,
  group: HeliosUniverseInstrumentConfig['group'],
): readonly HeliosUniverseInstrumentConfig[] {
  return Object.freeze(version.instruments.filter((row) => row.group === group));
}