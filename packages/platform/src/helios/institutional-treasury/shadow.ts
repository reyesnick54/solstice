import { asShadowTreasuryRunId } from './ids.ts';
import type { ShadowTreasuryOutcome, TreasuryRecommendation } from './types.ts';
import type { UtcInstant } from '../../../../domain/src/time.ts';

export function runShadowTreasuryEvaluation(input: {
  readonly recommendation: TreasuryRecommendation;
  readonly simulatedRealizedBenefitMinor: bigint;
  readonly at: UtcInstant;
  readonly seed: string;
  readonly constraintViolations?: readonly string[];
}): ShadowTreasuryOutcome {
  const projected = input.recommendation.expectedBenefitMinor - input.recommendation.estimatedCostsMinor;
  return Object.freeze({
    shadowRunId: asShadowTreasuryRunId(`shadow_${input.seed}`),
    recommendationId: input.recommendation.recommendationId,
    paperOnly: true,
    projectedBenefitMinor: projected,
    realizedBenefitMinor: input.simulatedRealizedBenefitMinor,
    constraintViolations: Object.freeze([...(input.constraintViolations ?? [])]),
    comparedAt: input.at,
  });
}