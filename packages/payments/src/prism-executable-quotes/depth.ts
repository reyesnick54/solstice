import type { FeeLine } from './types.ts';

export type OrderBookLevel = {
  readonly priceUnits: bigint;
  readonly quantityScaled: bigint;
  readonly sequence?: bigint;
};

export type OrderBookDepthResult = {
  readonly executableQuantity: bigint;
  readonly expectedAveragePriceUnits: bigint | null;
  readonly priceLevels: readonly { readonly priceUnits: bigint; readonly consumedQuantity: bigint }[];
  readonly grossConsideration: bigint;
  readonly fees: readonly FeeLine[];
  readonly netConsideration: bigint;
  readonly estimatedSlippageBps: bigint | null;
  readonly remainingUnfilledQuantity: bigint;
};

function sortLevels(side: 'BUY' | 'SELL', levels: readonly OrderBookLevel[]): OrderBookLevel[] {
  const copy = [...levels];
  copy.sort((a, b) => {
    if (side === 'BUY') {
      return a.priceUnits === b.priceUnits
        ? Number((a.sequence ?? 0n) - (b.sequence ?? 0n))
        : a.priceUnits < b.priceUnits
          ? -1
          : 1;
    }
    return a.priceUnits === b.priceUnits
      ? Number((a.sequence ?? 0n) - (b.sequence ?? 0n))
      : a.priceUnits > b.priceUnits
        ? -1
        : 1;
  });
  return copy;
}

/**
 * Walk eligible order-book depth for a purchase (BUY → asks) or sale (SELL → bids).
 * All arithmetic is bigint; no floating-point authoritative prices.
 */
export function computeOrderBookDepth(input: {
  readonly side: 'BUY' | 'SELL';
  readonly requestedQuantityScaled: bigint;
  readonly levels: readonly OrderBookLevel[];
  readonly takerFeeBps: bigint;
  readonly feeCurrency: string;
  readonly basePrecision: number;
}): OrderBookDepthResult {
  if (input.requestedQuantityScaled <= 0n) {
    throw new TypeError('requested quantity must be positive');
  }
  const sorted = sortLevels(input.side, input.levels);
  let remaining = input.requestedQuantityScaled;
  let gross = 0n;
  let filled = 0n;
  const walked: { priceUnits: bigint; consumedQuantity: bigint }[] = [];
  const best = sorted[0]?.priceUnits ?? null;
  let worst: bigint | null = null;

  for (const level of sorted) {
    if (remaining <= 0n) {
      break;
    }
    if (level.quantityScaled <= 0n || level.priceUnits <= 0n) {
      continue;
    }
    const take = level.quantityScaled < remaining ? level.quantityScaled : remaining;
    gross += take * level.priceUnits;
    filled += take;
    remaining -= take;
    worst = level.priceUnits;
    walked.push(Object.freeze({ priceUnits: level.priceUnits, consumedQuantity: take }));
  }

  const divisor = 10n ** BigInt(input.basePrecision);
  const grossConsideration = filled > 0n ? gross / divisor : 0n;
  const feeAmount = (grossConsideration * input.takerFeeBps) / 10_000n;
  const fees: FeeLine[] =
    feeAmount > 0n
      ? [
          Object.freeze({
            feeCode: 'TAKER',
            amountMinor: feeAmount,
            currency: input.feeCurrency,
            assetId: null,
          }),
        ]
      : [];
  const netConsideration = grossConsideration + feeAmount;
  const average = filled > 0n ? gross / filled : null;
  const slippage =
    best !== null && worst !== null && best > 0n
      ? ((worst > best ? worst - best : best - worst) * 10_000n) / best
      : null;

  return Object.freeze({
    executableQuantity: filled,
    expectedAveragePriceUnits: average,
    priceLevels: Object.freeze(walked),
    grossConsideration,
    fees: Object.freeze(fees),
    netConsideration,
    estimatedSlippageBps: slippage,
    remainingUnfilledQuantity: remaining,
  });
}