import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import type { InMemoryHeliosMultiAssetBarStore } from '../../multi-asset/bar-store.ts';
import type { HeliosBar15mObservation } from '../../multi-asset/index-bars.ts';
import { HeliosMarketObservationFabric } from '../../market-observation/ingest.ts';
import type { HeliosPersistableMarketBar } from './normalize.ts';
import {
  parseAlpacaDailyBars,
  parseKrakenDailyOhlc,
  persistableBarToOhlcvObservation,
  type NormalizeInstrumentContext,
} from './normalize.ts';
import { LiveAlpacaMarketDataClient } from './alpaca-client.ts';
import { LiveKrakenPublicMarketDataClient } from './kraken-public-client.ts';
import { LiveCoingeckoMarketDataClient } from './coingecko-client.ts';
import { primaryLiveMarketProvider } from './universe.ts';
import type { HeliosLiveMarketClock } from './rate-limit.ts';

export type LiveMarketIngestionDeps = {
  readonly clock: HeliosLiveMarketClock;
  readonly alpaca: LiveAlpacaMarketDataClient;
  readonly kraken: LiveKrakenPublicMarketDataClient;
  readonly coingecko: LiveCoingeckoMarketDataClient;
  readonly observationFabric?: HeliosMarketObservationFabric;
  readonly multiAssetBarStore?: InMemoryHeliosMultiAssetBarStore;
};

export type LiveDailyBarIngestResult =
  | {
      readonly ok: true;
      readonly instrumentId: string;
      readonly bars: readonly HeliosPersistableMarketBar[];
      readonly corroborationAttempted: boolean;
      readonly corroborationOk: boolean | null;
    }
  | { readonly ok: false; readonly instrumentId: string; readonly code: string; readonly message: string };

function toMultiAsset15mBar(bar: HeliosPersistableMarketBar, knowableAt: UtcInstant): HeliosBar15mObservation | null {
  if (bar.timeframe !== '15m') {
    return null;
  }
  return Object.freeze({
    instrumentId: bar.instrument.instrumentId as HeliosBar15mObservation['instrumentId'],
    barInterval: '15m',
    sourceEventTime: bar.sourceTimestamp,
    knowableAt,
    openMinor: bar.openMinorUnits,
    highMinor: bar.highMinorUnits,
    lowMinor: bar.lowMinorUnits,
    closeMinor: bar.closeMinorUnits,
    bidMinor: null,
    askMinor: null,
    spreadBps: null,
    sessionState: 'UNKNOWN',
    marketState: 'NORMAL',
    liquidityState: 'NORMAL',
    marketRegime: 'UNKNOWN',
    providerId: bar.providerId,
    observationId: bar.provenance.observationId,
  });
}

export class HeliosLiveMarketDataIngestion {
  private readonly deps: LiveMarketIngestionDeps;

  constructor(deps: LiveMarketIngestionDeps) {
    this.deps = deps;
  }

  async ingestDailyBars(input: {
    readonly instrument: NormalizeInstrumentContext;
    readonly providerSymbol: string;
    readonly krakenPair?: string;
    readonly range: { readonly from: UtcInstant; readonly to: UtcInstant };
  }): Promise<LiveDailyBarIngestResult> {
    const instrumentId = input.instrument.instrumentId;
    const provider = primaryLiveMarketProvider(instrumentId);
    let bars: readonly HeliosPersistableMarketBar[] = Object.freeze([]);
    let corroborationAttempted = false;
    let corroborationOk: boolean | null = null;

    if (provider === 'alpaca') {
      const assetClass = instrumentId.startsWith('CRYPTO:') ? 'crypto' : 'us_equity';
      const response = await this.deps.alpaca.fetchBars({
        assetClass,
        symbol: input.providerSymbol,
        timeframe: '1Day',
        start: input.range.from,
        end: input.range.to,
      });
      if (!response.ok) {
        return Object.freeze({
          ok: false,
          instrumentId,
          code: response.code,
          message: response.message,
        });
      }
      bars = parseAlpacaDailyBars({
        payload: response.data,
        instrument: input.instrument,
        providerSymbol: input.providerSymbol,
        receivedAt: response.receivedAt,
        assetClass,
      });
    } else {
      const pair = input.krakenPair ?? input.providerSymbol;
      const response = await this.deps.kraken.fetchOhlc({ pair, interval: 1440 });
      if (!response.ok) {
        return Object.freeze({
          ok: false,
          instrumentId,
          code: response.code,
          message: response.message,
        });
      }
      bars = parseKrakenDailyOhlc({
        payload: response.data,
        pair,
        instrument: input.instrument,
        receivedAt: response.receivedAt,
      });
      corroborationAttempted = true;
      const cg = await this.deps.coingecko.fetchReferenceQuote(instrumentId);
      corroborationOk = cg.ok;
    }

    const fabric = this.deps.observationFabric;
    if (fabric) {
      for (const bar of bars) {
        const observation = persistableBarToOhlcvObservation(bar);
        const ingest = fabric.ingest(observation);
        if (ingest.ok && this.deps.multiAssetBarStore) {
          const multi = toMultiAsset15mBar(bar, ingest.sealed.knowableAt);
          if (multi) {
            this.deps.multiAssetBarStore.append(multi);
          }
        }
      }
    }

    return Object.freeze({
      ok: true,
      instrumentId,
      bars,
      corroborationAttempted,
      corroborationOk,
    });
  }
}

export function defaultLiveMarketRange(nowMs: number, years = 2): { from: UtcInstant; to: UtcInstant } {
  const to = asUtcInstant(new Date(nowMs).toISOString());
  const fromMs = nowMs - years * 365.25 * 86_400_000;
  const from = asUtcInstant(new Date(fromMs).toISOString());
  return Object.freeze({ from, to });
}