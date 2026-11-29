import type { CommercialQuote, OfferEvaluationCriteria, ScoredCommercialOffer, NegotiationStrategyId } from './types.ts';
import type { StructuredNegotiationSession } from './types.ts';

function parseDeliveryHours(schedule: string): number {
  const match = /(\d+)\s*h/i.exec(schedule);
  return match ? Number(match[1]) : 999;
}

function parseCapacityUnits(capacity: string): number {
  const match = /(\d+)/.exec(capacity);
  return match ? Number(match[1]) : 0;
}

function hardEligibility(
  quote: CommercialQuote,
  session: StructuredNegotiationSession,
  criteria: OfferEvaluationCriteria,
): readonly string[] {
  const codes: string[] = [];
  if (quote.priceMinor > session.permittedBudgetMinor) {
    codes.push('EXCEEDS_PERMITTED_BUDGET');
  }
  if (quote.priceMinor > criteria.maxTotalCostMinor) {
    codes.push('EXCEEDS_EVALUATION_BUDGET');
  }
  if (!session.permittedCurrencies.includes(quote.currency)) {
    codes.push('CURRENCY_NOT_PERMITTED');
  }
  if (!session.authorizedCounterpartyRefs.includes(quote.providerAgentRef)) {
    codes.push('COUNTERPARTY_NOT_AUTHORIZED');
  }
  return Object.freeze(codes);
}

function scoreQuote(
  quote: CommercialQuote,
  refusalCodes: readonly string[],
  criteria: OfferEvaluationCriteria,
  strategyId: NegotiationStrategyId,
): ScoredCommercialOffer {
  const deliveryHours = parseDeliveryHours(quote.deliverySchedule);
  const capacityUnits = parseCapacityUnits(quote.availableCapacity);
  const serviceQualityScore = quote.requiredEvidenceRefs.length >= 1 ? 0.85 : 0.55;
  const providerReliability = quote.signatureHex.length > 0 ? 0.9 : 0.2;
  const contractualRiskScore = quote.contractualConditionRefs.length > 3 ? 0.7 : 0.3;
  const settlementRiskScore = quote.currency === 'USD' ? 0.2 : 0.5;
  let compositeScore = 0;
  if (refusalCodes.length === 0) {
    const costFactor = Number(criteria.maxTotalCostMinor - quote.priceMinor) / Number(criteria.maxTotalCostMinor || 1n);
    compositeScore =
      costFactor * 0.35 +
      serviceQualityScore * 0.2 +
      (1 / deliveryHours) * 40 * 0.15 +
      providerReliability * 0.15 +
      (capacityUnits / Math.max(criteria.minCapacityUnits, 1)) * 0.1 -
      contractualRiskScore * 0.1 -
      settlementRiskScore * 0.05;
  }
  return Object.freeze({
    quote,
    eligible: refusalCodes.length === 0,
    refusalCodes,
    totalCostMinor: quote.priceMinor,
    serviceQualityScore,
    deliveryHours,
    providerReliability,
    capacityUnits,
    contractualRiskScore,
    settlementRiskScore,
    compositeScore,
    strategyId,
  });
}

export function evaluateCommercialOffers(input: {
  readonly session: StructuredNegotiationSession;
  readonly quotes: readonly CommercialQuote[];
  readonly criteria: OfferEvaluationCriteria;
  readonly strategyId: NegotiationStrategyId;
}): readonly ScoredCommercialOffer[] {
  const scored = input.quotes.map((quote) => {
    const hard = hardEligibility(quote, input.session, input.criteria);
    const soft: string[] = [...hard];
    if (parseDeliveryHours(quote.deliverySchedule) > input.criteria.maxDeliveryHours) {
      soft.push('DELIVERY_TOO_SLOW');
    }
    if (parseCapacityUnits(quote.availableCapacity) < input.criteria.minCapacityUnits) {
      soft.push('INSUFFICIENT_CAPACITY');
    }
    return scoreQuote(quote, soft, input.criteria, input.strategyId);
  });
  return Object.freeze(
    [...scored].sort((a, b) => {
      if (a.eligible !== b.eligible) {
        return a.eligible ? -1 : 1;
      }
      return b.compositeScore - a.compositeScore;
    }),
  );
}

export function selectPreferredOffer(offers: readonly ScoredCommercialOffer[]): ScoredCommercialOffer | null {
  const eligible = offers.filter((row) => row.eligible);
  return eligible[0] ?? null;
}