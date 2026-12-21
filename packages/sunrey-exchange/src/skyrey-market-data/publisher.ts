import type { UtcInstant } from '@solstice/domain';
import { depthFromOrders, SequencedMarketData } from '../ops/market-data.ts';
import { ALPHA_MARKET_INSTRUMENT_SKRC_USD, SKRC_USD_ALPHA_MARKET_ID, type ExchangeMarketId } from '../ids.ts';
import type { DigitalOrder, ImmutableTrade } from '../types.ts';
import type { MarketDataSnapshot } from '../ops/types.ts';
import { skyreyBookToCanonicalSnapshot, skyreyTradeToCanonicalEvent } from './canonical.ts';

export const SKYREY_MARKET_DATA_SCHEMA = 'sunrey.skyrey.market-data.v1' as const;
export const SKYREY_MARKET_DATA_PERIOD_MS = 60_000;

export type SkyreyPublishedMarketData = {
  readonly schema: typeof SKYREY_MARKET_DATA_SCHEMA;
  readonly marketId: ExchangeMarketId;
  readonly instrument: typeof ALPHA_MARKET_INSTRUMENT_SKRC_USD;
  readonly sequence: bigint;
  readonly snapshot: MarketDataSnapshot;
  readonly trade: ImmutableTrade;
  readonly trades: readonly ImmutableTrade[];
  readonly canonicalTradeEvent: ReturnType<typeof skyreyTradeToCanonicalEvent>;
  readonly canonicalBookSnapshot: ReturnType<typeof skyreyBookToCanonicalSnapshot>;
};

/** Publishes SkyRey simulation market data from the canonical matching engine (I1 — price-only). */
export class SkyreyMarketDataPublisher {
  readonly sequenced = new SequencedMarketData('skyrey_md_session');
  readonly trades: ImmutableTrade[] = [];
  private lastSnapshot: MarketDataSnapshot | null = null;

  publishMatch(input: {
    readonly trade: ImmutableTrade;
    readonly orders: readonly DigitalOrder[];
    readonly now: UtcInstant;
  }): SkyreyPublishedMarketData {
    const marketId = SKRC_USD_ALPHA_MARKET_ID;
    if (input.trade.marketId !== marketId && input.trade.marketId !== 'market:skyrey-coin-usd-simulation') {
      throw new TypeError('trade is not a SkyRey simulation market');
    }
    this.trades.push(input.trade);
    const sequence = this.sequenced.next(marketId, 'DEPTH');
    const snapshot = this.sequenced.publishSnapshot({
      marketId,
      stream: 'DEPTH',
      state: 'OPEN',
      auctionState: null,
      orders: input.orders,
      lastTrade: input.trade,
      volume: this.trades.reduce((sum, row) => sum + row.quantity.scaledUnits, 0n),
      tradeCount: BigInt(this.trades.length),
      at: input.now,
    });
    this.lastSnapshot = snapshot;
    const depth = depthFromOrders(input.orders);
    return Object.freeze({
      schema: SKYREY_MARKET_DATA_SCHEMA,
      marketId,
      instrument: ALPHA_MARKET_INSTRUMENT_SKRC_USD,
      sequence,
      snapshot,
      trade: input.trade,
      trades: Object.freeze([...this.trades]),
      canonicalTradeEvent: skyreyTradeToCanonicalEvent(input.trade, input.now, sequence),
      canonicalBookSnapshot: skyreyBookToCanonicalSnapshot(depth, input.now, sequence),
    });
  }

  latest(): MarketDataSnapshot | null {
    return this.lastSnapshot;
  }
}