import { createHash } from 'node:crypto';

import { canonicalJsonStringify, hashRawPayload } from '@solstice/provider-sdk';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import { buildMarketTimeEnvelope } from '../md02/envelope.ts';
import type { OhlcvBar, MarketEntitlementMetadata, MarketProvenance, MarketQualityMetadata } from '../../market-observation/types.ts';
import { HELIOS_MARKET_TIME_SERIES_AUTHORITY, HELIOS_MARKET_TIME_SERIES_SCHEMA } from '../../market-observation/types.ts';
import { qualityForFreshObservation } from './classify.ts';
import type { LiveMarketDataQualityMark } from './types.ts';
import type { AlpacaBarsPayload, AlpacaStockBar, KrakenOhlcPayload, KrakenOhlcRow } from './types.ts';

/** JSON shape compatible with `CapitalMarketBar` for OPS01 persistence. */
export type HeliosPersistableMarketBar = {
  readonly schema: 'sunrey.capital-market.v1';
  readonly authority: 'REFERENCE_ONLY';
  readonly barId: string;
  readonly instrument: {
    readonly instrumentId: string;
    readonly symbol: string;
    readonly vendorSymbol: string;
    readonly assetClass: string;
    readonly venue: { readonly venueId: string; readonly mic: string | null; readonly displayName: string; readonly exchange: string | null };
    readonly currency: string;
    readonly isin: string | null;
    readonly figi: string | null;
    readonly providerNativeId: string;
  };
  readonly timeframe: '1d' | '15m' | '1m';
  readonly openMinorUnits: bigint;
  readonly highMinorUnits: bigint;
  readonly lowMinorUnits: bigint;
  readonly closeMinorUnits: bigint;
  readonly volumeUnits: bigint | null;
  readonly priceScale: number;
  readonly currency: string;
  readonly periodStart: UtcInstant;
  readonly periodEnd: UtcInstant;
  readonly providerId: string;
  readonly sourceTimestamp: UtcInstant;
  readonly arrivalTimestamp: UtcInstant;
  readonly entitlement: {
    readonly entitlementClass: string;
    readonly feedTier: string;
    readonly delayedMinutes: number | null;
    readonly licensedForRealtime: boolean;
    readonly providerDeclaredRealtime: boolean;
  };
  readonly provenance: {
    readonly providerId: string;
    readonly authorityClass: string;
    readonly sourceUrl: string | null;
    readonly rawPayloadHash: string;
    readonly observationId: string;
    readonly capability: string;
  };
};

export type NormalizeInstrumentContext = {
  readonly instrumentId: string;
  readonly symbol: string;
  readonly vendorSymbol: string;
  readonly assetClass: string;
  readonly venue: HeliosPersistableMarketBar['instrument']['venue'];
  readonly currency: string;
  readonly isin: string | null;
  readonly figi: string | null;
  readonly priceScale: number;
};

function decimalStringToMinor(value: string, scale: number): bigint {
  const trimmed = value.trim();
  if (!trimmed) return 0n;
  const negative = trimmed.startsWith('-');
  const body = negative ? trimmed.slice(1) : trimmed;
  const [whole, frac = ''] = body.split('.');
  const fracPadded = (frac + '0'.repeat(scale)).slice(0, scale);
  const minor = BigInt(whole || '0') * BigInt(10 ** scale) + BigInt(fracPadded || '0');
  return negative ? -minor : minor;
}

function numericToDecimalString(value: number): string {
  return Number.isFinite(value) ? value.toFixed(8).replace(/\.?0+$/, '') : '0';
}

function periodEndDaily(periodStart: UtcInstant): UtcInstant {
  const startMs = Date.parse(periodStart);
  const endMs = startMs + 86_400_000 - 1;
  return asUtcInstant(new Date(endMs).toISOString());
}

function buildProvenance(input: {
  readonly providerId: string;
  readonly capability: string;
  readonly sourceUrl: string;
  readonly rawPayload: string;
  readonly observationId: string;
}): HeliosPersistableMarketBar['provenance'] {
  return Object.freeze({
    providerId: input.providerId,
    authorityClass: 'reference_data',
    sourceUrl: input.sourceUrl,
    rawPayloadHash: hashRawPayload(input.rawPayload).digest,
    observationId: input.observationId,
    capability: input.capability,
  });
}

export function parseAlpacaDailyBars(input: {
  readonly payload: AlpacaBarsPayload;
  readonly instrument: NormalizeInstrumentContext;
  readonly providerSymbol: string;
  readonly receivedAt: UtcInstant;
  readonly assetClass: 'us_equity' | 'crypto';
}): readonly HeliosPersistableMarketBar[] {
  const bars: AlpacaStockBar[] = [];
  if (input.assetClass === 'crypto' && input.payload.bars && !Array.isArray(input.payload.bars)) {
    const keyed = input.payload.bars as unknown as Record<string, readonly AlpacaStockBar[]>;
    bars.push(...(keyed[input.providerSymbol] ?? []));
  } else if (Array.isArray(input.payload.bars)) {
    bars.push(...input.payload.bars);
  }
  const out: HeliosPersistableMarketBar[] = [];
  const scale = input.instrument.priceScale;
  for (const row of bars) {
    const periodStart = asUtcInstant(row.t);
    const periodEnd = periodEndDaily(periodStart);
    const barId = `alpaca:${input.instrument.instrumentId}:1d:${periodStart}`;
    const slicePayload = canonicalJsonStringify(row);
    out.push(
      Object.freeze({
        schema: 'sunrey.capital-market.v1',
        authority: 'REFERENCE_ONLY',
        barId,
        instrument: Object.freeze({
          instrumentId: input.instrument.instrumentId,
          symbol: input.instrument.symbol,
          vendorSymbol: input.providerSymbol,
          assetClass: input.instrument.assetClass,
          venue: input.instrument.venue,
          currency: input.instrument.currency,
          isin: input.instrument.isin,
          figi: input.instrument.figi,
          providerNativeId: input.providerSymbol,
        }),
        timeframe: '1d',
        openMinorUnits: decimalStringToMinor(numericToDecimalString(row.o), scale),
        highMinorUnits: decimalStringToMinor(numericToDecimalString(row.h), scale),
        lowMinorUnits: decimalStringToMinor(numericToDecimalString(row.l), scale),
        closeMinorUnits: decimalStringToMinor(numericToDecimalString(row.c), scale),
        volumeUnits: row.v !== undefined ? BigInt(Math.trunc(row.v)) : null,
        priceScale: scale,
        currency: input.instrument.currency,
        periodStart,
        periodEnd,
        providerId: 'alpaca',
        sourceTimestamp: periodStart,
        arrivalTimestamp: input.receivedAt,
        entitlement: Object.freeze({
          entitlementClass: 'realtime',
          feedTier: 'professional',
          delayedMinutes: null,
          licensedForRealtime: true,
          providerDeclaredRealtime: false,
        }),
        provenance: buildProvenance({
          providerId: 'alpaca',
          capability: input.assetClass === 'crypto' ? 'crypto_spot_historical_bars' : 'equity_historical_bars',
          sourceUrl: `https://data.alpaca.markets/${input.assetClass === 'crypto' ? 'v1beta3/crypto' : 'v2/stocks'}`,
          rawPayload: slicePayload,
          observationId: barId,
        }),
      }),
    );
  }
  return Object.freeze(out);
}

export function parseKrakenDailyOhlc(input: {
  readonly payload: KrakenOhlcPayload;
  readonly pair: string;
  readonly instrument: NormalizeInstrumentContext;
  readonly receivedAt: UtcInstant;
}): readonly HeliosPersistableMarketBar[] {
  const rows = Object.entries(input.payload.result).find(([key]) => key !== 'last')?.[1];
  if (!rows || !Array.isArray(rows)) {
    return Object.freeze([]);
  }
  const out: HeliosPersistableMarketBar[] = [];
  const scale = input.instrument.priceScale;
  for (const row of rows as KrakenOhlcRow[]) {
    const timestampSeconds = row[0];
    const periodStart = asUtcInstant(new Date(timestampSeconds * 1000).toISOString());
    const periodEnd = periodEndDaily(periodStart);
    const barId = `kraken:${input.instrument.instrumentId}:1d:${periodStart}`;
    const slicePayload = canonicalJsonStringify(row);
    out.push(
      Object.freeze({
        schema: 'sunrey.capital-market.v1',
        authority: 'REFERENCE_ONLY',
        barId,
        instrument: Object.freeze({
          instrumentId: input.instrument.instrumentId,
          symbol: input.instrument.symbol,
          vendorSymbol: input.pair,
          assetClass: input.instrument.assetClass,
          venue: input.instrument.venue,
          currency: input.instrument.currency,
          isin: input.instrument.isin,
          figi: input.instrument.figi,
          providerNativeId: input.pair,
        }),
        timeframe: '1d',
        openMinorUnits: decimalStringToMinor(row[1], scale),
        highMinorUnits: decimalStringToMinor(row[2], scale),
        lowMinorUnits: decimalStringToMinor(row[3], scale),
        closeMinorUnits: decimalStringToMinor(row[4], scale),
        volumeUnits: decimalStringToMinor(row[6], 8),
        priceScale: scale,
        currency: input.instrument.currency,
        periodStart,
        periodEnd,
        providerId: 'kraken',
        sourceTimestamp: periodStart,
        arrivalTimestamp: input.receivedAt,
        entitlement: Object.freeze({
          entitlementClass: 'realtime',
          feedTier: 'free_tier',
          delayedMinutes: null,
          licensedForRealtime: true,
          providerDeclaredRealtime: true,
        }),
        provenance: buildProvenance({
          providerId: 'kraken',
          capability: 'crypto_spot_historical_bars',
          sourceUrl: `https://api.kraken.com/0/public/OHLC?pair=${input.pair}`,
          rawPayload: slicePayload,
          observationId: barId,
        }),
      }),
    );
  }
  return Object.freeze(out);
}

function defaultEntitlement(): MarketEntitlementMetadata {
  return Object.freeze({
    entitlementClass: 'provider_feed_real_time',
    feedDelayClassification: 'real_time',
    delayedMinutes: null,
    licensedForRealtime: true,
    redistributionRestricted: true,
    commercialRestricted: false,
    unavailable: false,
  });
}

function marketQuality(mark: LiveMarketDataQualityMark): MarketQualityMetadata {
  return Object.freeze({
    qualityState: mark.qualityState,
    staleState: mark.staleState,
    quarantined: mark.qualityState !== 'VALID',
    quarantineReason: mark.qualityState !== 'VALID' ? 'STALE_OBSERVATION' : null,
  });
}

export function persistableBarToOhlcvObservation(
  bar: HeliosPersistableMarketBar,
  quality: LiveMarketDataQualityMark = qualityForFreshObservation(),
): OhlcvBar {
  const marketTime = buildMarketTimeEnvelope({
    exchangeEventTime: bar.sourceTimestamp,
    sunreyNetworkReceiveTime: bar.arrivalTimestamp,
    sunreyPersistTime: bar.arrivalTimestamp,
  });
  const provenance: MarketProvenance = Object.freeze({
    providerId: bar.providerId,
    sourceId: bar.instrument.instrumentId,
    authorityClass: 'reference_data',
    sourceUrl: bar.provenance.sourceUrl,
    rawPayloadHash: bar.provenance.rawPayloadHash,
    observationId: bar.provenance.observationId,
    capability: bar.provenance.capability,
    upstreamSourceRef: `${bar.providerId}:${bar.barId}`,
  });
  return Object.freeze({
    schema: HELIOS_MARKET_TIME_SERIES_SCHEMA,
    authority: HELIOS_MARKET_TIME_SERIES_AUTHORITY,
    observationType: 'ohlcv_bar',
    instrumentId: bar.instrument.instrumentId,
    timeframe: bar.timeframe === '1d' ? '1d' : '15m',
    openMinorUnits: bar.openMinorUnits,
    highMinorUnits: bar.highMinorUnits,
    lowMinorUnits: bar.lowMinorUnits,
    closeMinorUnits: bar.closeMinorUnits,
    volumeUnits: bar.volumeUnits ?? 0n,
    startTime: bar.periodStart,
    endTime: bar.periodEnd,
    sourceTimestamp: bar.sourceTimestamp,
    arrivalTimestamp: bar.arrivalTimestamp,
    availabilityTimestamp: marketTime.knowableAt,
    providerId: bar.providerId,
    venue: bar.instrument.venue.venueId,
    entitlement: defaultEntitlement(),
    provenance,
    quality: marketQuality(quality),
    sequence: null,
  });
}

export function observationIdForBar(bar: HeliosPersistableMarketBar): string {
  return createHash('sha256').update(bar.barId).digest('hex').slice(0, 32);
}