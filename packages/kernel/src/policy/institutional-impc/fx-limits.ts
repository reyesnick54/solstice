import type { UtcInstant } from '../../../../domain/src/time.ts';
import { applyFxConversion, Money } from '../../../../money/src/money.ts';
import type { AggregateTransactionLimit } from './types.ts';

export type InstitutionalFxRate = {
  readonly base: string;
  readonly quote: string;
  readonly numerator: bigint;
  readonly denominator: bigint;
  readonly timestamp: UtcInstant;
  readonly sourceId: string;
};

export type ReferenceRateLookup = {
  getReferenceRate(base: string, quote: string, at: UtcInstant): InstitutionalFxRate | undefined;
};

export type FxLimitEvaluation =
  | { readonly ok: true; readonly equivalentMinorUnits: bigint; readonly rateTimestamp: UtcInstant }
  | {
      readonly ok: false;
      readonly reason: 'IMPC_FX_VALUATION_MISSING' | 'IMPC_FX_VALUATION_STALE' | 'IMPC_CURRENCY_MISMATCH';
    };

export function equivalentMinorUnits(input: {
  readonly amountMinorUnits: bigint;
  readonly sourceCurrency: string;
  readonly limit: AggregateTransactionLimit;
  readonly at: UtcInstant;
  readonly rates: ReferenceRateLookup;
  readonly stale?: boolean;
}): FxLimitEvaluation {
  const { limit, sourceCurrency, amountMinorUnits, at, rates } = input;
  if (sourceCurrency === limit.equivalentCurrency) {
    return Object.freeze({ ok: true, equivalentMinorUnits: amountMinorUnits, rateTimestamp: at });
  }
  const rate = rates.getReferenceRate(sourceCurrency, limit.equivalentCurrency, at);
  if (!rate || rate.sourceId !== limit.fxValuationSourceId) {
    return Object.freeze({ ok: false, reason: 'IMPC_FX_VALUATION_MISSING' });
  }
  if (input.stale === true) {
    return Object.freeze({ ok: false, reason: 'IMPC_FX_VALUATION_STALE' });
  }
  try {
    const amount = Money.fromMinorUnits(amountMinorUnits, sourceCurrency);
    const converted = applyFxConversion(amount, {
      from: rate.base,
      to: rate.quote,
      rate: { numerator: rate.numerator, denominator: rate.denominator },
      timestamp: rate.timestamp,
    });
    return Object.freeze({
      ok: true,
      equivalentMinorUnits: converted.minorUnits,
      rateTimestamp: rate.timestamp,
    });
  } catch {
    return Object.freeze({ ok: false, reason: 'IMPC_CURRENCY_MISMATCH' });
  }
}

export function exceedsAggregateLimit(input: {
  readonly spentMinorUnits: bigint;
  readonly transactionMinorUnits: bigint;
  readonly limit: AggregateTransactionLimit;
  readonly sourceCurrency: string;
  readonly at: UtcInstant;
  readonly rates: ReferenceRateLookup;
  readonly stale?: boolean;
}): { readonly exceeded: boolean; readonly reason?: 'IMPC_AGGREGATE_LIMIT' | 'IMPC_FX_VALUATION_MISSING' | 'IMPC_FX_VALUATION_STALE' | 'IMPC_CURRENCY_MISMATCH' } {
  const txEq = equivalentMinorUnits({
    amountMinorUnits: input.transactionMinorUnits,
    sourceCurrency: input.sourceCurrency,
    limit: input.limit,
    at: input.at,
    rates: input.rates,
    ...(input.stale !== undefined ? { stale: input.stale } : {}),
  });
  if (!txEq.ok) {
    return Object.freeze({ exceeded: true, reason: txEq.reason });
  }
  const total = input.spentMinorUnits + txEq.equivalentMinorUnits;
  const max = BigInt(input.limit.maxMinorUnits);
  if (total > max) {
    return Object.freeze({ exceeded: true, reason: 'IMPC_AGGREGATE_LIMIT' });
  }
  return Object.freeze({ exceeded: false });
}