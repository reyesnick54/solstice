import {
  MARKET_DATA_EVENT_AUTHORITY,
  MARKET_DATA_EVENT_SCHEMA_VERSION,
  type MarketBookSnapshot,
  type MarketTradeEvent,
} from '../market-data/canonical-events.ts';
import { ALPHA_MARKET_INSTRUMENT_SKRC_USD } from '../ids.ts';
import type { ImmutableTrade } from '../types.ts';
import type { MarketDataBook } from '../ops/types.ts';
import type { UtcInstant } from '@solstice/domain';

const INSTRUMENT_ID = ALPHA_MARKET_INSTRUMENT_SKRC_USD;
const VENUE_ID = 'sunrey-exchange-simulation';
const PROVIDER_ID = 'sunrey-exchange-matching-engine';

function provenance(now: UtcInstant, sourceSequence: bigint | null) {
  return Object.freeze({
    instrumentId: INSTRUMENT_ID,
    venueId: VENUE_ID,
    providerId: PROVIDER_ID,
    sourceFeedId: 'skyrey-skrc-usd-simulation',
    sourceSequence,
    sourceRef: `${VENUE_ID}:${INSTRUMENT_ID}`,
    entitlementRef: 'simulation:skyrey-spot',
    qualityState: 'VALID' as const,
    eventTime: now,
    exchangeTime: now,
    providerPublishTime: now,
    sunreyReceiveTime: now,
    normalizedTime: now,
    knowableAt: now,
  });
}

export function skyreyTradeToCanonicalEvent(trade: ImmutableTrade, now: UtcInstant, sequence: bigint): MarketTradeEvent {
  return Object.freeze({
    schemaVersion: MARKET_DATA_EVENT_SCHEMA_VERSION,
    eventKind: 'MarketTradeEvent',
    authority: MARKET_DATA_EVENT_AUTHORITY,
    grantsExecutionAuthority: false,
    eventId: `skyrey-trade:${trade.tradeId}`,
    ...provenance(now, sequence),
    tradeId: trade.tradeId,
    price: trade.price.priceUnits.toString(),
    quantity: trade.quantity.scaledUnits.toString(),
    aggressorSide: 'unknown',
  });
}

export function skyreyBookToCanonicalSnapshot(
  depth: MarketDataBook,
  now: UtcInstant,
  sequence: bigint,
): MarketBookSnapshot {
  return Object.freeze({
    schemaVersion: MARKET_DATA_EVENT_SCHEMA_VERSION,
    eventKind: 'MarketBookSnapshot',
    authority: MARKET_DATA_EVENT_AUTHORITY,
    grantsExecutionAuthority: false,
    eventId: `skyrey-book:${depth.marketId}:${sequence.toString()}`,
    ...provenance(now, sequence),
    bids: depth.bids.map((row) => Object.freeze({ price: row.priceUnits.toString(), quantity: row.quantity.toString() })),
    asks: depth.asks.map((row) => Object.freeze({ price: row.priceUnits.toString(), quantity: row.quantity.toString() })),
    bookSequence: sequence,
  });
}