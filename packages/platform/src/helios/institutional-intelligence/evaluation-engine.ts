import type { HardTreasuryConstraints } from '../institutional-treasury/types.ts';
import type { InstitutionalFinancialRecommendation, RecommendationEvaluationResult } from './types.ts';

export function evaluateInstitutionalRecommendation(input: {
  readonly recommendation: InstitutionalFinancialRecommendation;
  readonly constraints: HardTreasuryConstraints;
  readonly mandateCurrencyAllowList: readonly string[];
  readonly aggregateTransferCapMinor: bigint;
  readonly cumulativePlannedMinor: bigint;
  readonly policyBlocksAiOverride: boolean;
  readonly policyViolation?: string | null;
}): RecommendationEvaluationResult {
  const blockers: string[] = [];
  let policyOverride = false;

  if (input.policyViolation) {
    blockers.push(`policy_violation:${input.policyViolation}`);
    policyOverride = true;
  }

  if (input.policyBlocksAiOverride && input.recommendation.supportingEvidence.verificationStatus === 'STALE') {
    blockers.push('stale_evidence');
    policyOverride = true;
  }

  if (!input.mandateCurrencyAllowList.includes(input.recommendation.currency)) {
    blockers.push('mandate_currency_exceeded');
  }

  const projected = input.cumulativePlannedMinor + input.recommendation.financialAmountMinor;
  if (projected > input.aggregateTransferCapMinor) {
    blockers.push('aggregate_treasury_limit_exceeded');
  }

  const currencyLimit = input.constraints.riskLimitsByCurrency[input.recommendation.currency] ?? 0n;
  if (currencyLimit > 0n && input.recommendation.financialAmountMinor > currencyLimit) {
    blockers.push('max_single_transfer_exceeded');
    policyOverride = true;
  }

  const netBenefit = input.recommendation.expectedBenefitMinor - input.recommendation.estimatedCostMinor;

  const rankingScore =
    blockers.length > 0
      ? -1
      : Number(netBenefit > 0n ? netBenefit : 0n) +
        (input.recommendation.supportingEvidence.verificationStatus === 'VERIFIED' ? 1000 : 0);

  return Object.freeze({
    recommendationId: input.recommendation.recommendationId,
    eligible: blockers.length === 0,
    policyOverride,
    blockers: Object.freeze([...blockers]),
    rankingScore,
    expectedFinancialBenefitMinor: netBenefit > 0n ? netBenefit : 0n,
    operationalFeasibility: blockers.length === 0 ? 'FEASIBLE' : blockers.includes('stale_evidence') ? 'CONDITIONAL' : 'INFEASIBLE',
  });
}

export function selectPreferredRecommendation(
  recommendations: readonly InstitutionalFinancialRecommendation[],
  evaluations: readonly RecommendationEvaluationResult[],
): InstitutionalFinancialRecommendation | null {
  const evalMap = new Map(evaluations.map((e) => [e.recommendationId, e]));
  let best: InstitutionalFinancialRecommendation | null = null;
  let bestScore = -Infinity;
  for (const rec of recommendations) {
    const ev = evalMap.get(rec.recommendationId);
    if (!ev?.eligible || ev.policyOverride) {
      continue;
    }
    if (ev.rankingScore > bestScore) {
      bestScore = ev.rankingScore;
      best = rec;
    }
  }
  return best;
}