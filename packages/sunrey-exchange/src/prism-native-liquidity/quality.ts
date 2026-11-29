import type { UtcInstant } from '../../../domain/src/time.ts';
import type { ExchangeMarketId } from '../ids.ts';
import { sortBook } from '../matching.ts';
import type { DigitalOrder, ImmutableTrade } from '../types.ts';
import type { LiquidityQualityReport, NativeLiquidityState } from './types.ts';

function depthWithinDeviation(orders: readonly DigitalOrder[], side: 'BUY' | 'SELL', best: bigint, deviationBps: bigint): bigint {
  if (best <= 0n) {
    return 0n;
  }
  let depth = 0n;
  for (const order of orders) {
    if (order.side !== side || !order.limitPrice) {
      continue;
    }
    const price = order.limitPrice.priceUnits;
    const within =
      side === 'BUY'
        ? price >= best - (best * deviationBps) / 10_000n
        : price <= best + (best * deviationBps) / 10_000n;
    if (within) {
      depth += order.remaining.scaledUnits;
    }
  }
  return depth;
}

function walkImpact(asks: readonly DigitalOrder[], size: bigint): bigint {
  let remaining = size;
  let last = asks[0]?.limitPrice?.priceUnits ?? 0n;
  const start = last;
  for (const ask of asks) {
    if (!ask.limitPrice || remaining <= 0n) {
      break;
    }
    const take = ask.remaining.scaledUnits > remaining ? remaining : ask.remaining.scaledUnits;
    remaining -= take;
    last = ask.limitPrice.priceUnits;
  }
  if (start <= 0n || last <= start) {
    return 0n;
  }
  return ((last - start) * 10_000n) / start;
}

export function measureLiquidityQuality(input: {
  readonly marketId: ExchangeMarketId;
  readonly orders: readonly DigitalOrder[];
  readonly trades: readonly ImmutableTrade[];
  readonly state: NativeLiquidityState;
  readonly providerOrderCounts: Readonly<Record<string, number>>;
  readonly at: UtcInstant;
}): LiquidityQualityReport {
  const marketOrders = input.orders.filter((o) => o.marketId === input.marketId && o.remaining.scaledUnits > 0n);
  const book = sortBook(marketOrders);
  const bestBid = input.state.bestBid ?? 0n;
  const bestAsk = input.state.bestAsk ?? 0n;
  const depthAt10BpsBid = bestBid > 0n ? depthWithinDeviation(marketOrders, 'BUY', bestBid, 10n) : 0n;
  const depthAt10BpsAsk = bestAsk > 0n ? depthWithinDeviation(marketOrders, 'SELL', bestAsk, 10n) : 0n;
  const spreads: bigint[] = [];
  if (input.state.bidAskSpread !== null) {
    spreads.push(input.state.bidAskSpread);
  }
  const averageSpreadUnits = spreads.length > 0 ? spreads.reduce((a, b) => a + b, 0n) / BigInt(spreads.length) : null;
  const maxSpreadUnits = spreads.length > 0 ? spreads.reduce((a, b) => (a > b ? a : b)) : null;
  const totalOrders = marketOrders.length;
  const filledTrades = input.trades.filter((t) => t.marketId === input.marketId).length;
  const orderFillRatioBps = totalOrders > 0 ? (BigInt(filledTrades) * 10_000n) / BigInt(totalOrders) : 0n;
  const quoteAvailabilityRatio = input.state.marketDataFresh ? 10_000n : 0n;
  const sizes = [input.state.executableAskDepth / 20n, input.state.executableAskDepth / 10n, input.state.executableAskDepth / 5n].filter(
    (s) => s > 0n,
  );
  const priceImpactBySize: Record<string, bigint> = {};
  for (const size of sizes) {
    priceImpactBySize[String(size)] = walkImpact(book.asks, size);
  }
  const counts = Object.values(input.providerOrderCounts);
  const totalCount = counts.reduce((a, b) => a + b, 0);
  const maxCount = counts.reduce((a, b) => (b > a ? b : a), 0);
  const providerConcentrationBps = totalCount > 0 ? (BigInt(maxCount) * 10_000n) / BigInt(totalCount) : 0n;
  const resilienceScoreBps =
    input.state.executableAskDepth > 0n && input.state.executableBidDepth > 0n ? 8_000n : input.state.executableAskDepth > 0n ? 4_000n : 1_000n;
  return Object.freeze({
    marketId: input.marketId,
    at: input.at,
    depthAt10BpsBid,
    depthAt10BpsAsk,
    averageSpreadUnits,
    maxSpreadUnits,
    quoteAvailabilityRatio,
    orderFillRatioBps,
    priceImpactBySize: Object.freeze(priceImpactBySize),
    providerConcentrationBps,
    resilienceScoreBps,
    settlementSuccessRateBps: 10_000n,
  });
}