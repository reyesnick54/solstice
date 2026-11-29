import type { InstitutionalFinancialRecommendation } from './types.ts';
import { materializeInstitutionalFinancialRecommendation } from './recommendations.ts';
import type { VerifiedFinancialContextBundle } from './types.ts';
import type { TreasuryRecommendation } from '../institutional-treasury/types.ts';
import { asTreasuryRecommendationId } from '../institutional-treasury/ids.ts';
import { RECOMMENDATION_ACTION_KINDS } from './taxonomy.ts';

/**
 * Independent analytical agents may produce competing recommendations.
 * Ranking uses deterministic evaluation — not AI consensus.
 */
export function buildCompetingTreasuryRecommendations(input: {
  readonly primary: TreasuryRecommendation | null;
  readonly contextBundle: VerifiedFinancialContextBundle;
  readonly shortfallMinor: bigint;
  readonly currency: string;
  readonly seed: string;
}): readonly InstitutionalFinancialRecommendation[] {
  if (!input.primary) {
    return Object.freeze([]);
  }

  const primary = materializeInstitutionalFinancialRecommendation({
    treasury: input.primary,
    contextBundle: input.contextBundle,
    financialAmountMinor: input.shortfallMinor,
    currency: input.currency,
    actionKind: RECOMMENDATION_ACTION_KINDS.FUNDING_SHORTFALL_MITIGATION,
  });

  const altRoute = input.primary.alternatives.find((a) => a.feasible && a.route.routeId !== input.primary!.alternatives[0]?.route.routeId);
  if (!altRoute) {
    return Object.freeze([primary]);
  }

  const challengerTreasury: TreasuryRecommendation = Object.freeze({
    ...input.primary,
    recommendationId: asTreasuryRecommendationId(`${String(input.primary.recommendationId)}:agent_b`),
    proposedAction: `Agent B proposes ${altRoute.narrative}`,
    expectedBenefitMinor: altRoute.estimatedBenefitMinor,
    estimatedCostsMinor: altRoute.estimatedCostMinor,
    risks: Object.freeze([...altRoute.risks, 'higher_latency']),
    alternatives: input.primary.alternatives,
    assumptions: Object.freeze([
      ...input.primary.assumptions,
      Object.freeze({ key: 'agent_lane', value: 'competing_analyst_b' }),
    ]),
  });

  const challenger = materializeInstitutionalFinancialRecommendation({
    treasury: challengerTreasury,
    contextBundle: input.contextBundle,
    financialAmountMinor: input.shortfallMinor,
    currency: input.currency,
    actionKind: RECOMMENDATION_ACTION_KINDS.PAYMENT_ROUTE_SELECTION,
  });

  return Object.freeze([primary, challenger]);
}