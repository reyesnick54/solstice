/**
 * HELIOS live read-only market data (helios.data.market).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
  capabilityActivationStoreWithActive,
  runWithLiveCapabilityResolutionOptions,
} from '../packages/config/src/live-capability-resolution-context.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { liveGateFor } from './helpers/live-capability-gate.ts';
import {
  ALPACA_CREDENTIAL_KEY_ENV,
  ALPACA_CREDENTIAL_SECRET_ENV,
  HELIOS_DATA_MARKET_CAPABILITY,
  HeliosLiveMarketRateLimiter,
  LiveAlpacaMarketDataClient,
  LiveCoingeckoMarketDataClient,
  LiveKrakenPublicMarketDataClient,
  parseAlpacaDailyBars,
  parseKrakenDailyOhlc,
  persistableBarToOhlcvObservation,
  qualityForProviderFailure,
} from '../packages/platform/src/helios/market-data/live/index.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, 'fixtures/helios-live-market-data');

const NOW_MS = Date.parse('2024-12-15T12:00:00.000Z');
const clock = {
  nowMs: () => NOW_MS,
  sleep: async () => {},
};

const DATA_MARKET_GATE = liveGateFor([HELIOS_DATA_MARKET_CAPABILITY]);

function liveEnv(): Record<string, string> {
  return {
    SUNREY_LIVE_CAPABILITIES: HELIOS_DATA_MARKET_CAPABILITY,
    SUNREY_LIVE_AUTHORIZED_BY: 'test-operator',
    [ALPACA_CREDENTIAL_KEY_ENV]: 'test-key-id',
    [ALPACA_CREDENTIAL_SECRET_ENV]: 'test-secret',
  };
}

describe('HELIOS live market data', () => {
  it('adapter refuses to start when capability is inactive', () => {
    assert.throws(
      () =>
        new LiveAlpacaMarketDataClient({
          clock,
          env: { SUNREY_LIVE_AUTHORIZED_BY: 'x' },
        }),
      /not active/,
    );
    assert.throws(
      () =>
        new LiveKrakenPublicMarketDataClient({
          clock,
          env: {},
        }),
      /not active/,
    );
  });

  it('normalizes Alpaca daily bars from recorded fixtures', () => {
    const payload = JSON.parse(readFileSync(join(FIXTURES, 'alpaca-spy-daily.json'), 'utf8'));
    const receivedAt = asUtcInstant('2024-12-15T12:00:00.000Z');
    const bars = parseAlpacaDailyBars({
      payload,
      receivedAt,
      assetClass: 'us_equity',
      providerSymbol: 'SPY',
      instrument: {
        instrumentId: 'SECURITY:US:SPY:ARCX',
        symbol: 'SPY',
        vendorSymbol: 'SPY',
        assetClass: 'etf',
        venue: Object.freeze({ venueId: 'ARCX', mic: 'ARCX', displayName: 'NYSE Arca', exchange: 'ARCA' }),
        currency: 'USD',
        isin: null,
        figi: null,
        priceScale: 2,
      },
    });
    assert.equal(bars.length, 2);
    assert.equal(bars[0]?.closeMinorUnits, 60688n);
    assert.equal(bars[0]?.providerId, 'alpaca');
    const obs = persistableBarToOhlcvObservation(bars[0]!);
    assert.equal(obs.observationType, 'ohlcv_bar');
    assert.equal(obs.provenance.capability, 'equity_historical_bars');
    assert.ok(Date.parse(obs.availabilityTimestamp!) >= Date.parse(obs.sourceTimestamp));
  });

  it('normalizes Kraken OHLC from recorded fixtures', () => {
    const payload = JSON.parse(readFileSync(join(FIXTURES, 'kraken-btc-ohlc.json'), 'utf8'));
    const bars = parseKrakenDailyOhlc({
      payload,
      pair: 'XBTUSD',
      receivedAt: asUtcInstant('2024-12-15T12:00:00.000Z'),
      instrument: {
        instrumentId: 'CRYPTO:GLOBAL:BTC:USD:SIM',
        symbol: 'BTCUSD',
        vendorSymbol: 'XBTUSD',
        assetClass: 'crypto',
        venue: Object.freeze({ venueId: 'SIM', mic: 'XSIM', displayName: 'Sim', exchange: 'SIM' }),
        currency: 'USD',
        isin: null,
        figi: null,
        priceScale: 2,
      },
    });
    assert.equal(bars.length, 2);
    assert.equal(bars[0]?.providerId, 'kraken');
  });

  it('classifies provider failures as STALE / PROVIDER_DEGRADED', () => {
    const rateLimited = qualityForProviderFailure('RATE_LIMITED');
    assert.equal(rateLimited.staleState, 'STALE');
    assert.equal(rateLimited.providerDegraded, true);
    assert.equal(rateLimited.qualityState, 'DEGRADED_STALE');
    const outage = qualityForProviderFailure('NETWORK');
    assert.equal(outage.providerDegraded, true);
    assert.equal(outage.staleState, 'STALE');
  });

  it('rate limiter blocks bursts per provider', () => {
    const limiter = new HeliosLiveMarketRateLimiter(clock, {
      alpaca: { requestsPerSecond: 2 },
    });
    assert.equal(limiter.acquire('alpaca').allowed, true);
    assert.equal(limiter.acquire('alpaca').allowed, true);
    const third = limiter.acquire('alpaca');
    assert.equal(third.allowed, false);
  });

  it('live Alpaca client uses injectable transport and never calls network when fetch not invoked', async () => {
    await runWithLiveCapabilityResolutionOptions(
      { activationStore: capabilityActivationStoreWithActive([HELIOS_DATA_MARKET_CAPABILITY]) },
      async () => {
    let calls = 0;
    const client = new LiveAlpacaMarketDataClient({
      clock,
      env: liveEnv(),
      liveGate: DATA_MARKET_GATE,
      fetchFn: async () => {
        calls += 1;
        return new Response(readFileSync(join(FIXTURES, 'alpaca-spy-daily.json')), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    });
    const from = asUtcInstant('2022-12-15T00:00:00.000Z');
    const to = asUtcInstant('2024-12-15T00:00:00.000Z');
    const result = await client.fetchBars({
      assetClass: 'us_equity',
      symbol: 'SPY',
      timeframe: '1Day',
      start: from,
      end: to,
    });
    assert.equal(result.ok, true);
    assert.equal(calls, 1);
      },
    );
  });

  it('CoinGecko live wrapper gates fetch behind capability', async () => {
    await runWithLiveCapabilityResolutionOptions(
      { activationStore: capabilityActivationStoreWithActive([HELIOS_DATA_MARKET_CAPABILITY]) },
      async () => {
    let calls = 0;
    const client = new LiveCoingeckoMarketDataClient({
      clock,
      env: liveEnv(),
      liveGate: DATA_MARKET_GATE,
      fetchFn: async () => {
        calls += 1;
        return new Response(
          JSON.stringify({
            bitcoin: { usd: 101200.3, last_updated_at: 1734134400 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    });
    const quote = await client.fetchReferenceQuote('CRYPTO:GLOBAL:BTC:USD:SIM');
    assert.equal(quote.ok, true);
    assert.equal(calls, 1);
      },
    );
  });
});