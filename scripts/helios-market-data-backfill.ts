#!/usr/bin/env node
/**
 * Backfill HELIOS live market daily bars (2y default) into Postgres via OPS01 persistence.
 *
 * Requires `helios.data.market` active in SUNREY_LIVE_CAPABILITIES and provider credentials. Run outside
 * a Render release build, also set SUNREY_BUILD_BRANCH=main and SUNREY_BUILD_COMMIT=<full sha of the
 * checked-out main commit> (automated activation, ADR-0059).
 * Does not run when the capability is inactive (live clients refuse construction).
 */

import { isLiveCapabilityActive, systemClock } from '@solstice/config';
import { resolveCapitalMarketInstrument } from '../packages/sunrey-exchange/src/capital-market/instrument-registry.ts';
import { createCapitalMarketBarStore } from '../packages/sunrey-exchange/src/capital-market/bar-store.ts';
import { persistHeliosMarketBarState } from '../packages/persistence/src/growth/pg-helios-market-bar-store.ts';
import { createDurableRuntime, persistenceAvailable, preparePersistence } from '../tests/persistence/helpers.ts';
import type { CapitalMarketBar } from '../packages/sunrey-exchange/src/capital-market/types.ts';
import {
  HELIOS_DATA_MARKET_CAPABILITY,
  HELIOS_LIVE_MARKET_DATA_UNIVERSE,
  HeliosLiveMarketDataIngestion,
  LiveAlpacaMarketDataClient,
  LiveCoingeckoMarketDataClient,
  LiveKrakenPublicMarketDataClient,
  defaultLiveMarketRange,
  primaryLiveMarketProvider,
  type NormalizeInstrumentContext,
} from '../packages/platform/src/helios/market-data/live/index.ts';

function instrumentContext(instrumentId: string): NormalizeInstrumentContext | null {
  const row = resolveCapitalMarketInstrument(instrumentId);
  if (!row) return null;
  return Object.freeze({
    instrumentId: row.instrumentId,
    symbol: row.symbol,
    vendorSymbol: row.vendorSymbol,
    assetClass: row.assetClass,
    venue: row.venue,
    currency: row.currency,
    isin: row.isin,
    figi: row.figi,
    priceScale: 2,
  });
}

function providerSymbol(instrumentId: string, provider: 'alpaca' | 'kraken'): string | null {
  const row = resolveCapitalMarketInstrument(instrumentId);
  if (!row) return null;
  return row.providerSymbols[provider] ?? null;
}

async function main(): Promise<void> {
  if (!isLiveCapabilityActive(HELIOS_DATA_MARKET_CAPABILITY)) {
    console.error(`Capability ${HELIOS_DATA_MARKET_CAPABILITY} is not active; refusing network backfill.`);
    process.exit(1);
  }

  const clockMs = Date.parse(systemClock().now());
  const clock = {
    nowMs: () => clockMs,
    sleep: async (ms: number) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
    },
  };
  const alpaca = new LiveAlpacaMarketDataClient({ clock });
  const kraken = new LiveKrakenPublicMarketDataClient({ clock });
  const coingecko = new LiveCoingeckoMarketDataClient({ clock });
  const ingestion = new HeliosLiveMarketDataIngestion({ clock, alpaca, kraken, coingecko });
  const range = defaultLiveMarketRange(clockMs, 2);
  const barStore = createCapitalMarketBarStore();

  let failures = 0;
  for (const instrumentId of HELIOS_LIVE_MARKET_DATA_UNIVERSE) {
    const ctx = instrumentContext(instrumentId);
    if (!ctx) {
      console.error(`skip ${instrumentId}: not in capital market registry`);
      failures += 1;
      continue;
    }
    const provider = primaryLiveMarketProvider(instrumentId);
    const symbol = providerSymbol(instrumentId, provider);
    if (!symbol) {
      console.error(`skip ${instrumentId}: no ${provider} symbol mapping`);
      failures += 1;
      continue;
    }
    const krakenPair = provider === 'kraken' ? symbol : undefined;
    const result = await ingestion.ingestDailyBars({
      instrument: ctx,
      providerSymbol: symbol,
      krakenPair,
      range,
    });
    if (!result.ok) {
      console.error(`ingest failed ${instrumentId}: ${result.code} ${result.message}`);
      failures += 1;
      continue;
    }
    const stored = barStore.putMany(result.bars as unknown as readonly CapitalMarketBar[]);
    console.error(
      `ok ${instrumentId}: bars=${result.bars.length} stored=${stored.stored} duplicates=${stored.duplicates}`,
    );
  }

  if (!persistenceAvailable()) {
    console.error('PostgreSQL persistence unavailable; bars kept in memory only');
    process.exit(failures > 0 ? 1 : 0);
  }

  const env = await preparePersistence();
  const runtime = await createDurableRuntime(env);
  const pool = runtime.session.pools.customer;
  await persistHeliosMarketBarState(pool, barStore.snapshot());
  await runtime.close();
  console.error(`persisted ${barStore.snapshot().bars.length} bars to growth.helios_market_bar`);
  process.exit(failures > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});