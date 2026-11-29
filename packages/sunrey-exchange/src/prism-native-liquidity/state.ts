import type { UtcInstant } from '../../../domain/src/time.ts';
import type { ExchangeMarketId } from '../ids.ts';
import { sortBook } from '../matching.ts';
import type { DigitalOrder, ImmutableTrade } from '../types.ts';
import type { NativeLiquidityState } from './types.ts';

export function buildNativeLiquidityState(input: {
  readonly marketId: ExchangeMarketId;
  readonly orders: readonly DigitalOrder[];
  readonly trades: readonly ImmutableTrade[];
  readonly marketMakerAccountIds: ReadonlySet<string>;
  readonly reservedLiquidity: bigint;
  readonly at: UtcInstant;
  readonly priorSnapshotAt: UtcInstant | null;
  readonly volatilityEstimateBps: bigint;
}): NativeLiquidityState {
  const marketOrders = input.orders.filter((o) => o.marketId === input.marketId && o.remaining.scaledUnits > 0n);
  const book = sortBook(marketOrders);
  const executableBidDepth = book.bids.reduce((sum, o) => sum + o.remaining.scaledUnits, 0n);
  const executableAskDepth = book.asks.reduce((sum, o) => sum + o.remaining.scaledUnits, 0n);
  const bestBid = book.bids[0]?.limitPrice?.priceUnits ?? null;
  const bestAsk = book.asks[0]?.limitPrice?.priceUnits ?? null;
  const bidAskSpread = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;
  const mmQty = marketOrders
    .filter((o) => input.marketMakerAccountIds.has(o.exchangeAccountId))
    .reduce((sum, o) => sum + o.remaining.scaledUnits, 0n);
  const totalDepth = executableBidDepth + executableAskDepth;
  const committedLiquidity = mmQty;
  const availableLiquidity = totalDepth > committedLiquidity ? totalDepth - committedLiquidity : 0n;
  const liquidityConcentrationBps = totalDepth > 0n ? (mmQty * 10_000n) / totalDepth : 0n;
  const recentExecutedVolume = input.trades
    .filter((t) => t.marketId === input.marketId)
    .reduce((sum, t) => sum + t.quantity.scaledUnits, 0n);
  const imbalanceBps =
    totalDepth > 0n ? ((executableBidDepth - executableAskDepth) * 10_000n) / totalDepth : null;
  const freshnessMs = input.priorSnapshotAt ? Date.parse(input.at) - Date.parse(input.priorSnapshotAt) : 0;
  const marketDataFresh = freshnessMs <= 5_000;
  return Object.freeze({
    marketId: input.marketId,
    at: input.at,
    executableBidDepth,
    executableAskDepth,
    bestBid,
    bestAsk,
    bidAskSpread,
    marketMakerInventory: mmQty,
    committedLiquidity,
    reservedLiquidity: input.reservedLiquidity,
    availableLiquidity,
    liquidityConcentrationBps,
    recentExecutedVolume,
    orderBookImbalanceBps: imbalanceBps,
    volatilityEstimateBps: input.volatilityEstimateBps,
    marketDataFresh,
    dataFreshnessMs: freshnessMs,
  });
}