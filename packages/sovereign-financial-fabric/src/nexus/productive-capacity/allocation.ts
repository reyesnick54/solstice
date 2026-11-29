import type { CapacityDiscoveryQuery, ProductiveCapacityOfferV1 } from './types.ts';
import { createEconomicCapacityEvaluationEngine } from './evaluation-engine.ts';
import { normalizeOfferForComparison } from './normalization.ts';

export type AllocationPreference = {
  readonly diversifyProviders: boolean;
  readonly principalOperatorPreference?: string;
};

export type AllocationResult = {
  readonly offer: ProductiveCapacityOfferV1;
  readonly evaluationScore: number;
};

const evaluator = createEconomicCapacityEvaluationEngine();

export function selectOptimalCapacityAllocation(
  offers: readonly ProductiveCapacityOfferV1[],
  query: CapacityDiscoveryQuery,
  preference: AllocationPreference = { diversifyProviders: false },
): AllocationResult | null {
  const scored = offers
    .map((offer) => {
      const evaluation = evaluator.evaluate(offer, query);
      if (!evaluation.qualified) {
        return null;
      }
      const normalized = normalizeOfferForComparison(offer);
      let score = evaluation.providerReliability + evaluation.expectedPerformanceScore;
      score -= Number(normalized.unitPriceMinor) / 1_000_000;
      if (preference.principalOperatorPreference === offer.authorizedOperatorRef) {
        score += 25;
      }
      return { offer, score };
    })
    .filter((row): row is { offer: ProductiveCapacityOfferV1; score: number } => row !== null);

  if (scored.length === 0) {
    return null;
  }

  if (preference.diversifyProviders) {
    const byOperator = new Map<string, { offer: ProductiveCapacityOfferV1; score: number }>();
    for (const row of scored) {
      const existing = byOperator.get(row.offer.authorizedOperatorRef);
      if (!existing || row.score > existing.score) {
        byOperator.set(row.offer.authorizedOperatorRef, row);
      }
    }
    const diversified = [...byOperator.values()].sort((a, b) => b.score - a.score);
    const top = diversified[0];
    return top ? { offer: top.offer, evaluationScore: top.score } : null;
  }

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0]!;
  return { offer: best.offer, evaluationScore: best.score };
}