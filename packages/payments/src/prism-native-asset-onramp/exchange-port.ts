/**
 * Bounded exchange quotation and execution port for SFF3-024.
 * Full quote infrastructure extensions belong in SFF3-026 — no parallel pricing engine.
 */

import type { UtcInstant } from '../../../domain/src/time.ts';
import type { Money } from '../../../money/src/money.ts';
import type { NativeTargetAsset, PurchaseExecutionPreference } from './types.ts';

export type OnRampExchangeQuoteRequest = {
  readonly customerId: string;
  readonly targetNativeAsset: NativeTargetAsset;
  readonly spendFiat: Money;
  readonly preference: PurchaseExecutionPreference;
  readonly minimumNativeQuantity: bigint;
  readonly now: UtcInstant;
};

export type OnRampExchangeQuote = {
  readonly quoteRef: string;
  readonly targetNativeAsset: NativeTargetAsset;
  readonly indicativeNativeQuantity: bigint;
  readonly maximumFees: Money;
  readonly expiresAt: UtcInstant;
  readonly executable: boolean;
  readonly liquidityAvailable: boolean;
};

export type OnRampExchangeOrderRequest = {
  readonly quoteRef: string;
  readonly customerId: string;
  readonly walletRef: string;
  readonly idempotencyKey: string;
  readonly now: UtcInstant;
};

export type OnRampExchangeOrderResult = {
  readonly orderRef: string;
  readonly status: 'SUBMITTED' | 'PARTIALLY_FILLED' | 'FILLED' | 'REJECTED' | 'CANCELLED';
  readonly filledNativeQuantity: bigint;
  readonly averagePriceMinorPerUnit: bigint | null;
  readonly reason: string | null;
};

export type OnRampExchangePort = {
  quote(request: OnRampExchangeQuoteRequest): OnRampExchangeQuote;
  submitOrder(request: OnRampExchangeOrderRequest): OnRampExchangeOrderResult;
  peekQuote(quoteRef: string): OnRampExchangeQuote | null;
};

export type SimulatedExchangeConfig = {
  readonly defaultLiquidityNative: bigint;
  /** When set, fill quantity = indicative * numerator / denominator (integer only). */
  readonly partialFillNumerator?: bigint;
  readonly partialFillDenominator?: bigint;
  readonly rejectInsufficientLiquidity?: boolean;
  readonly quoteTtlSeconds?: number;
};

export function createSimulatedOnRampExchangePort(config: SimulatedExchangeConfig = {
  defaultLiquidityNative: 1_000_000_000n,
}): OnRampExchangePort {
  const quotes = new Map<string, OnRampExchangeQuote>();
  let seq = 0;
  const ttl = config.quoteTtlSeconds ?? 300;

  const nativePriceMinor = (asset: NativeTargetAsset): bigint =>
    asset === 'SUNREY' ? 100n : 50n;

  return {
    quote(request) {
      const liquidity = config.rejectInsufficientLiquidity ? 0n : config.defaultLiquidityNative;
      const price = nativePriceMinor(request.targetNativeAsset);
      const spend = request.spendFiat.minorUnits;
      const qty = spend / price;
      const executable = qty >= request.minimumNativeQuantity && liquidity >= qty;
      const quote: OnRampExchangeQuote = Object.freeze({
        quoteRef: `onramp_q_${++seq}`,
        targetNativeAsset: request.targetNativeAsset,
        indicativeNativeQuantity: qty,
        maximumFees: Object.freeze({ ...request.spendFiat, minorUnits: spend / 100n }),
        expiresAt: new Date(Date.parse(request.now) + ttl * 1000).toISOString() as UtcInstant,
        executable,
        liquidityAvailable: liquidity >= qty,
      });
      quotes.set(quote.quoteRef, quote);
      return quote;
    },
    submitOrder(request) {
      const quote = quotes.get(request.quoteRef);
      if (!quote) {
        return Object.freeze({
          orderRef: `ord_miss_${request.idempotencyKey}`,
          status: 'REJECTED' as const,
          filledNativeQuantity: 0n,
          averagePriceMinorPerUnit: null,
          reason: 'QUOTE_NOT_FOUND',
        });
      }
      const expired = Date.parse(request.now) > Date.parse(quote.expiresAt);
      if (expired) {
        return Object.freeze({
          orderRef: `ord_exp_${request.idempotencyKey}`,
          status: 'REJECTED' as const,
          filledNativeQuantity: 0n,
          averagePriceMinorPerUnit: null,
          reason: 'QUOTE_EXPIRED',
        });
      }
      if (!quote.executable || !quote.liquidityAvailable) {
        return Object.freeze({
          orderRef: `ord_noliq_${request.idempotencyKey}`,
          status: 'REJECTED' as const,
          filledNativeQuantity: 0n,
          averagePriceMinorPerUnit: null,
          reason: 'INSUFFICIENT_LIQUIDITY',
        });
      }
      const num = config.partialFillNumerator ?? 1n;
      const den = config.partialFillDenominator ?? 1n;
      const filled = (quote.indicativeNativeQuantity * num) / den;
      const status = num < den ? 'PARTIALLY_FILLED' as const : 'FILLED' as const;
      return Object.freeze({
        orderRef: `ord_${request.idempotencyKey}`,
        status,
        filledNativeQuantity: filled,
        averagePriceMinorPerUnit: quote.targetNativeAsset === 'SUNREY' ? 100n : 50n,
        reason: null,
      });
    },
    peekQuote(quoteRef) {
      return quotes.get(quoteRef) ?? null;
    },
  };
}