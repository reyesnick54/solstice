import { asUtcInstant } from '@solstice/domain';

import { createHeliosMultiAssetUniverseStore, type HeliosMultiAssetUniverseStore } from './store.ts';

/** Fixture Kraken liquidity rank (no network) — fills crypto universe to top 10. */
export const FIXTURE_KRAKEN_LIQUIDITY_RANK = Object.freeze([
  'ADA',
  'DOT',
  'LINK',
  'AVAX',
  'MATIC',
  'LTC',
  'ATOM',
  'UNI',
  'BCH',
  'ALGO',
] as const);

export function seedHeliosProductionMultiAssetUniverse(now = asUtcInstant('2026-12-14T00:00:00.000Z')): HeliosMultiAssetUniverseStore {
  const store = createHeliosMultiAssetUniverseStore();
  store.publishVersion({
    cryptoVenueLiquidityRank: FIXTURE_KRAKEN_LIQUIDITY_RANK,
    publishedAt: now,
  });
  return store;
}