import type { CommercialQuote, ScoredCommercialOffer } from './types.ts';

export type NegotiationPerformanceMetrics = {
  readonly quoteAvailabilityRate: number;
  readonly negotiationCompletion: boolean;
  readonly costSavingsAgainstBaselineMinor: bigint;
  readonly constraintComplianceRate: number;
  readonly counterpartyReliabilityAverage: number;
  readonly authorizationOutcome: 'PENDING' | 'ESCALATED' | 'ALLOWED' | 'REFUSED';
  readonly computationalCostUnits: number;
};

export function computeNegotiationMetrics(input: {
  readonly quotesRequested: number;
  readonly quotesReceived: number;
  readonly baselinePriceMinor: bigint;
  readonly selected: ScoredCommercialOffer | null;
  readonly offers: readonly ScoredCommercialOffer[];
  readonly authorizationOutcome: NegotiationPerformanceMetrics['authorizationOutcome'];
  readonly computationalCostUnits: number;
  readonly completed: boolean;
}): NegotiationPerformanceMetrics {
  const quoteAvailabilityRate = input.quotesRequested === 0 ? 0 : input.quotesReceived / input.quotesRequested;
  const eligible = input.offers.filter((row) => row.eligible);
  const constraintComplianceRate = input.offers.length === 0 ? 1 : eligible.length / input.offers.length;
  const reliability =
    eligible.length === 0
      ? 0
      : eligible.reduce((sum, row) => sum + row.providerReliability, 0) / eligible.length;
  const savings =
    input.selected && input.baselinePriceMinor > input.selected.quote.priceMinor
      ? input.baselinePriceMinor - input.selected.quote.priceMinor
      : 0n;
  return Object.freeze({
    quoteAvailabilityRate,
    negotiationCompletion: input.completed,
    costSavingsAgainstBaselineMinor: savings,
    constraintComplianceRate,
    counterpartyReliabilityAverage: reliability,
    authorizationOutcome: input.authorizationOutcome,
    computationalCostUnits: input.computationalCostUnits,
  });
}

export function baselinePriceFromQuotes(quotes: readonly CommercialQuote[]): bigint {
  if (quotes.length === 0) {
    return 0n;
  }
  return quotes.reduce((max, quote) => (quote.priceMinor > max ? quote.priceMinor : max), 0n);
}