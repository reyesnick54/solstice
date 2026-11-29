import { createHash, randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import { computeOrderBookDepth, type OrderBookLevel } from './depth.ts';
import { evaluateExecutionProtections } from './execution-protections.ts';
import { evaluateMarketGuards, type MarketGuardPolicy } from './market-guards.ts';
import {
  FORBIDDEN_EXECUTABLE_PRICE_SOURCES,
  isExecutableClassification,
  type EligibleExecutablePriceSource,
} from './taxonomy.ts';
import type {
  ExecutableEconomicQuote,
  MarketDataReference,
  QuoteComputationRequest,
  RepriceDecision,
} from './types.ts';
import { freezeQuote } from './types.ts';

export type QuoteBuilderInput = QuoteComputationRequest & {
  readonly now: UtcInstant;
  readonly levels: readonly OrderBookLevel[];
  readonly marketReference: MarketDataReference;
  readonly guardPolicy: MarketGuardPolicy;
  readonly referenceMidPriceUnits: bigint;
  readonly basePrecision: number;
  readonly quoteCurrency: string;
  readonly destinationAmountMinor: bigint;
};

function bindingDigest(payload: string): string {
  return createHash('sha256').update(`SUNREY|PRISM|EXECUTABLE_QUOTE|v1|${payload}`).digest('hex');
}

export function rejectForbiddenPriceSource(source: string): void {
  if ((FORBIDDEN_EXECUTABLE_PRICE_SOURCES as readonly string[]).includes(source)) {
    throw new Error(`forbidden executable price source: ${source}`);
  }
}

export function buildExecutableQuote(input: QuoteBuilderInput): {
  readonly quote: ExecutableEconomicQuote | null;
  readonly depth: ReturnType<typeof computeOrderBookDepth>;
  readonly guard: ReturnType<typeof evaluateMarketGuards>;
  readonly protections: ReturnType<typeof evaluateExecutionProtections>;
  readonly reasons: readonly string[];
} {
  rejectForbiddenPriceSource(input.priceSource);

  const depth = computeOrderBookDepth({
    side: input.side,
    requestedQuantityScaled: input.requestedQuantityScaled,
    levels: input.levels,
    takerFeeBps: input.takerFeeBps,
    feeCurrency: input.quoteCurrency,
    basePrecision: input.basePrecision,
  });

  const bestBid = input.side === 'SELL' ? input.levels[0]?.priceUnits ?? null : null;
  const bestAsk = input.side === 'BUY' ? input.levels[0]?.priceUnits ?? null : null;

  const guard = evaluateMarketGuards({
    now: input.now,
    policy: input.guardPolicy,
    reference: input.marketReference,
    levels: input.levels,
    side: input.side,
    referenceMidPriceUnits: input.referenceMidPriceUnits,
    bestBid,
    bestAsk,
    providerQuoteValid: input.priceSource !== 'AUTHENTICATED_PROVIDER_QUOTE' || input.marketReference.bindingDigest.length > 0,
  });

  const protections = evaluateExecutionProtections(depth, input.protections, input.quoteCurrency);

  const reasons: string[] = [];
  if (!guard.ok) {
    reasons.push(...guard.reasons);
  }
  if (!protections.ok) {
    reasons.push(...protections.reasons);
  }

  const expiresAt = new Date(Date.parse(input.now) + input.quoteTtlMs).toISOString() as UtcInstant;
  const executable = reasons.length === 0 && depth.executableQuantity > 0n;
  const classification = executable ? 'EXECUTABLE_UNRESERVED' : 'INDICATIVE';

  const quoteId = input.quoteId || randomUUID();
  const evidenceRef = `ev:prism:quote:${quoteId}`;
  const providerBinding = bindingDigest(
    `${quoteId}|${input.marketId}|${depth.grossConsideration}|${input.marketReference.sequence}`,
  );

  const quote = freezeQuote(
    Object.freeze({
      quoteId,
      quoteIssuer: input.issuer,
      authorizedPrincipal: input.principalId,
      marketId: input.marketId,
      sourceAsset: input.sourceAsset,
      destinationAsset: input.destinationAsset,
      sourceAmountMinor: depth.grossConsideration,
      destinationAmountMinor: input.destinationAmountMinor || depth.executableQuantity,
      unitPriceUnits: depth.expectedAveragePriceUnits ?? 0n,
      feeBreakdown: depth.fees,
      fxRateNumerator: input.fxRate?.numerator ?? null,
      fxRateDenominator: input.fxRate?.denominator ?? null,
      maxPermittedSlippageBps: input.maxPermittedSlippageBps,
      liquiditySource: input.liquiditySource,
      priceSource: input.priceSource,
      availableExecutableQuantity: depth.executableQuantity,
      classification,
      settlementConditions: 'SIMULATION_EXECUTABLE_TERMS',
      evidenceReference: evidenceRef,
      providerBindingDigest: providerBinding,
      marketDataSequence: input.marketReference.sequence,
      marketDataObservedAt: input.marketReference.observedAt,
      createdAt: input.now,
      expiresAt,
      guaranteedExecution: isExecutableClassification(classification),
      indicative: classification === 'INDICATIVE',
    }),
  );

  return Object.freeze({
    quote: executable ? quote : Object.freeze({ ...quote, classification: 'INDICATIVE' as const, guaranteedExecution: false, indicative: true }),
    depth,
    guard,
    protections,
    reasons: Object.freeze(reasons),
  });
}

export function quoteExpired(quote: ExecutableEconomicQuote, now: UtcInstant): boolean {
  return Date.parse(now) > Date.parse(quote.expiresAt);
}

export function authorizeQuoteForExecution(quote: ExecutableEconomicQuote, now: UtcInstant): readonly string[] {
  const reasons: string[] = [];
  if (quote.indicative || quote.classification === 'INDICATIVE') {
    reasons.push('INDICATIVE_NOT_EXECUTABLE');
  }
  if (quoteExpired(quote, now)) {
    reasons.push('QUOTE_EXPIRED');
  }
  if (quote.classification === 'WITHDRAWN' || quote.classification === 'EXPIRED') {
    reasons.push('QUOTE_NOT_ACTIVE');
  }
  return Object.freeze(reasons);
}

export function evaluateReprice(
  prior: ExecutableEconomicQuote,
  next: ExecutableEconomicQuote,
  maxWorseSlippageBps: bigint,
): RepriceDecision {
  const reasons: string[] = [];
  if (prior.unitPriceUnits === next.unitPriceUnits) {
    return Object.freeze({ required: false, priorQuoteId: prior.quoteId, newQuote: null, reasons: Object.freeze([]) });
  }
  const worse =
    next.unitPriceUnits > prior.unitPriceUnits
      ? ((next.unitPriceUnits - prior.unitPriceUnits) * 10_000n) / prior.unitPriceUnits
      : 0n;
  if (worse > maxWorseSlippageBps) {
    reasons.push('REPRICE_OUTSIDE_APPROVED_LIMITS');
    return Object.freeze({ required: true, priorQuoteId: prior.quoteId, newQuote: next, reasons: Object.freeze(reasons) });
  }
  return Object.freeze({ required: true, priorQuoteId: prior.quoteId, newQuote: next, reasons: Object.freeze(['MATERIAL_MARKET_MOVE']) });
}

export function assertEligiblePriceSource(source: EligibleExecutablePriceSource): void {
  rejectForbiddenPriceSource(source);
}

export function indicativeMoneyAmount(currency: string, minor: bigint): Money {
  return Money.fromMinorUnits(minor, currency as never);
}