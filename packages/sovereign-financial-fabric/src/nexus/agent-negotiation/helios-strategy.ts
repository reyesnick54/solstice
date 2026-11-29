import { sanitizeEconomicMessageForHelios } from '../economic-message-protocol/helios-safety.ts';
import type { HeliosNegotiationStrategyPort, ScoredCommercialOffer, OfferEvaluationCriteria } from './types.ts';
import { generateBoundedCounteroffer } from './strategies.ts';

export function createHeliosNegotiationStrategyPort(): HeliosNegotiationStrategyPort {
  return Object.freeze({
    compareOffers(input) {
      const sanitizedObjective = sanitizeEconomicMessageForHelios({
        messageType: 'NEGOTIATION_ANALYSIS',
        structuredFields: { criteria: input.criteria },
        naturalLanguage: input.sanitizedObjective,
      });
      const ranked = [...input.offers]
        .filter((row) => row.eligible)
        .sort((a, b) => b.compositeScore - a.compositeScore)
        .map((row) => row.quote.quoteId);
      return Object.freeze({
        rankedQuoteIds: Object.freeze(ranked),
        rationale: sanitizedObjective.safeForInference
          ? 'Helios ranked eligible offers by composite score without granting execution authority'
          : 'Helios analysis completed with untrusted external text redacted',
      });
    },
    proposeCounteroffer(input) {
      const counter = generateBoundedCounteroffer({
        quote: input.quote,
        permittedBudgetMinor: input.permittedBudgetMinor,
        round: input.round,
        maxConcessionBps: 500,
      });
      if (counter === null) {
        return null;
      }
      return Object.freeze({
        counterPriceMinor: counter,
        rationale: 'Bounded concession within permitted budget',
      });
    },
  });
}

export function heliosCannotAuthorizeFinancialExecution(): true {
  return true;
}

export function explainCommercialRecommendation(input: {
  readonly offers: readonly ScoredCommercialOffer[];
  readonly selected: ScoredCommercialOffer | null;
  readonly heliosRationale: string;
}): string {
  if (!input.selected) {
    return 'No eligible offer selected. All candidates failed hard constraints.';
  }
  return [
    `Selected provider ${input.selected.quote.providerAgentRef} at ${input.selected.quote.priceMinor.toString()} ${input.selected.quote.currency}.`,
    `Composite score ${input.selected.compositeScore.toFixed(4)}; delivery ${input.selected.deliveryHours}h.`,
    input.heliosRationale,
    'Recommendation is non-binding until independent principal authorization.',
  ].join(' ');
}