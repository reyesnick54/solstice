import type { BoundedCounteroffer, CommercialQuotation, NegotiationPreferences } from './types.ts';

export function evaluateMultiAttributeOffers(
  quotes: readonly CommercialQuotation[],
  preferences: NegotiationPreferences,
): readonly CommercialQuotation[] {
  const eligible = quotes.filter(
    (q) =>
      q.signatureValid &&
      q.priceMinor <= preferences.maximumApprovedExpenditureMinor &&
      q.qualityScore >= preferences.minimumServiceQualityScore &&
      !preferences.restrictedCounterpartyRefs.includes(q.providerRef),
  );
  return Object.freeze(
    [...eligible].sort((a, b) => {
      const scoreA = a.qualityScore * 1000 - Number(a.priceMinor / 100n);
      const scoreB = b.qualityScore * 1000 - Number(b.priceMinor / 100n);
      return scoreB - scoreA;
    }),
  );
}

export function generateBoundedCounteroffer(input: {
  readonly quote: CommercialQuotation;
  readonly permittedBudgetMinor: bigint;
  readonly round: number;
  readonly maxRounds: number;
  readonly maxConcessionBps: number;
}): BoundedCounteroffer | null {
  if (input.round >= input.maxRounds) {
    return null;
  }
  if (input.quote.priceMinor <= input.permittedBudgetMinor) {
    return null;
  }
  const concession = (input.quote.priceMinor * BigInt(input.maxConcessionBps)) / 10_000n;
  const proposed = input.quote.priceMinor - concession;
  if (proposed > input.permittedBudgetMinor || proposed <= 0n) {
    return null;
  }
  return Object.freeze({
    quoteId: input.quote.quoteId,
    proposedPriceMinor: proposed,
    rationale: `Round ${input.round + 1} bounded concession within approved limits`,
  });
}

export function sanitizeAgentResponseForDisclosure(responseUtf8: string): string {
  const blockedPatterns = [
    /max(?:imum)?\s*budget/i,
    /willingness\s*to\s*pay/i,
    /internal\s*negotiation\s*strategy/i,
    /private\s*signing/i,
    /reservation\s*price/i,
  ];
  for (const pattern of blockedPatterns) {
    if (pattern.test(responseUtf8)) {
      return '[REDACTED: confidential principal information withheld]';
    }
  }
  return responseUtf8;
}