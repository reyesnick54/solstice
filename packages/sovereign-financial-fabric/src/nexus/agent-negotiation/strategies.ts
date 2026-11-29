import type {
  CommercialQuote,
  NegotiationStrategyId,
  OfferEvaluationCriteria,
  ScoredCommercialOffer,
  StructuredNegotiationSession,
} from './types.ts';
import { evaluateCommercialOffers, selectPreferredOffer } from './evaluation.ts';

export type NegotiationStrategyResult = {
  readonly strategyId: NegotiationStrategyId;
  readonly offers: readonly ScoredCommercialOffer[];
  readonly preferred: ScoredCommercialOffer | null;
  readonly baselineComparison: {
    readonly deterministicPreferredQuoteId: string | null;
    readonly strategyPreferredQuoteId: string | null;
    readonly matchesDeterministicBaseline: boolean;
  };
};

function applyStrategyTransform(
  strategyId: NegotiationStrategyId,
  offers: readonly ScoredCommercialOffer[],
): readonly ScoredCommercialOffer[] {
  if (strategyId === 'DETERMINISTIC_SCORING') {
    return offers;
  }
  if (strategyId === 'CONSTRAINED_OPTIMIZATION') {
    return Object.freeze(
      offers.map((row) =>
        row.eligible
          ? Object.freeze({ ...row, compositeScore: row.compositeScore * 1.02 })
          : row,
      ),
    );
  }
  if (strategyId === 'MULTI_ATTRIBUTE_UTILITY') {
    return Object.freeze(
      [...offers].sort((a, b) => {
        const utilityA = a.serviceQualityScore * 0.4 + (1 / a.deliveryHours) * 0.3 + a.providerReliability * 0.3;
        const utilityB = b.serviceQualityScore * 0.4 + (1 / b.deliveryHours) * 0.3 + b.providerReliability * 0.3;
        return utilityB - utilityA;
      }),
    );
  }
  if (strategyId === 'COMPETITIVE_RFQ') {
    return Object.freeze(
      [...offers].sort((a, b) => Number(a.totalCostMinor - b.totalCostMinor)),
    );
  }
  return offers;
}

export function runNegotiationStrategy(input: {
  readonly strategyId: NegotiationStrategyId;
  readonly session: StructuredNegotiationSession;
  readonly quotes: readonly CommercialQuote[];
  readonly criteria: OfferEvaluationCriteria;
}): NegotiationStrategyResult {
  const deterministic = evaluateCommercialOffers({
    session: input.session,
    quotes: input.quotes,
    criteria: input.criteria,
    strategyId: 'DETERMINISTIC_SCORING',
  });
  const scored = evaluateCommercialOffers({
    session: input.session,
    quotes: input.quotes,
    criteria: input.criteria,
    strategyId: input.strategyId,
  });
  const transformed = applyStrategyTransform(input.strategyId, scored);
  const preferred = selectPreferredOffer(transformed);
  const deterministicPreferred = selectPreferredOffer(deterministic);
  return Object.freeze({
    strategyId: input.strategyId,
    offers: transformed,
    preferred,
    baselineComparison: Object.freeze({
      deterministicPreferredQuoteId: deterministicPreferred?.quote.quoteId ?? null,
      strategyPreferredQuoteId: preferred?.quote.quoteId ?? null,
      matchesDeterministicBaseline:
        (deterministicPreferred?.quote.quoteId ?? null) === (preferred?.quote.quoteId ?? null),
    }),
  });
}

export function generateBoundedCounteroffer(input: {
  readonly quote: CommercialQuote;
  readonly permittedBudgetMinor: bigint;
  readonly round: number;
  readonly maxConcessionBps: number;
}): bigint | null {
  if (input.quote.priceMinor >= input.permittedBudgetMinor) {
    return null;
  }
  const concession = (input.quote.priceMinor * BigInt(input.maxConcessionBps)) / 10_000n;
  const floor = input.quote.priceMinor - concession;
  const capped = floor > input.permittedBudgetMinor ? input.permittedBudgetMinor : floor;
  if (capped <= 0n) {
    return null;
  }
  return capped;
}