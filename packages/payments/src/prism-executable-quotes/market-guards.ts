import type { UtcInstant } from '../../../domain/src/time.ts';
import type { OrderBookLevel } from './depth.ts';
import type { MarketDataReference } from './types.ts';

export type MarketGuardPolicy = {
  readonly maxPriceDeviationBps: bigint;
  readonly maxMarketDataAgeMs: number;
  readonly maxSpreadBps: bigint;
  readonly minDepthQuantity: bigint;
};

export type MarketGuardResult = {
  readonly ok: boolean;
  readonly reasons: readonly string[];
};

export function evaluateMarketGuards(input: {
  readonly now: UtcInstant;
  readonly policy: MarketGuardPolicy;
  readonly reference: MarketDataReference;
  readonly levels: readonly OrderBookLevel[];
  readonly side: 'BUY' | 'SELL';
  readonly referenceMidPriceUnits: bigint;
  readonly bestBid: bigint | null;
  readonly bestAsk: bigint | null;
  readonly providerQuoteValid: boolean;
}): MarketGuardResult {
  const reasons: string[] = [];
  const age = Date.parse(input.now) - Date.parse(input.reference.observedAt);
  if (age > input.policy.maxMarketDataAgeMs) {
    reasons.push('MARKET_DATA_STALE');
  }
  if (!input.providerQuoteValid) {
    reasons.push('INVALID_PROVIDER_QUOTATION');
  }
  if (input.bestBid !== null && input.bestAsk !== null && input.bestBid >= input.bestAsk) {
    reasons.push('CROSSED_OR_INCONSISTENT_BOOK');
  }
  if (input.bestBid !== null && input.referenceMidPriceUnits > 0n) {
    const dev = ((input.bestBid > input.referenceMidPriceUnits
      ? input.bestBid - input.referenceMidPriceUnits
      : input.referenceMidPriceUnits - input.bestBid) *
      10_000n) /
      input.referenceMidPriceUnits;
    if (dev > input.policy.maxPriceDeviationBps) {
      reasons.push('PRICE_DEVIATION_EXCEEDED');
    }
  }
  if (input.bestBid !== null && input.bestAsk !== null && input.bestAsk > 0n) {
    const spread = ((input.bestAsk - input.bestBid) * 10_000n) / input.bestAsk;
    if (spread > input.policy.maxSpreadBps) {
      reasons.push('ABNORMAL_SPREAD');
    }
  }
  const depth = input.levels.reduce((sum, l) => sum + l.quantityScaled, 0n);
  if (depth < input.policy.minDepthQuantity) {
    reasons.push('INSUFFICIENT_DEPTH');
  }
  return Object.freeze({ ok: reasons.length === 0, reasons: Object.freeze(reasons) });
}

export function detectLiquidityWithdrawal(
  priorDepth: bigint,
  currentDepth: bigint,
  thresholdBps: bigint,
): boolean {
  if (priorDepth <= 0n) {
    return false;
  }
  const drop = ((priorDepth - currentDepth) * 10_000n) / priorDepth;
  return drop > thresholdBps;
}