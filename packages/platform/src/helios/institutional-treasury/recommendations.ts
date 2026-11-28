import type { UtcInstant } from '../../../../domain/src/time.ts';
import { treasuryRecommendationIdFor } from './ids.ts';
import { RECOMMENDATION_DISPOSITIONS, RECOMMENDATION_KINDS } from './taxonomy.ts';
import type {
  ForecastUncertainty,
  FundingAlternative,
  InstitutionalTreasuryState,
  TreasuryRecommendation,
} from './types.ts';
import { buildTreasuryRecommendationIntent } from './action-intent-bridge.ts';

export function buildTreasuryRecommendation(input: {
  readonly state: InstitutionalTreasuryState;
  readonly currency: string;
  readonly shortfallMinor: bigint;
  readonly chosen: FundingAlternative | null;
  readonly alternatives: readonly FundingAlternative[];
  readonly uncertainty: ForecastUncertainty;
  readonly expiresAt: UtcInstant;
  readonly actorId: string;
  readonly seed: string;
  readonly sourceTreasuryAccountId: string;
  readonly destinationTreasuryAccountId: string;
  readonly institutionAccountId: string;
}): TreasuryRecommendation | null {
  if (input.shortfallMinor <= 0n || !input.chosen) {
    return null;
  }

  const evidenceRefs = Object.freeze([
    ...input.state.accounts.filter((a) => a.currency === input.currency).map((a) => a.evidenceRef),
    ...(input.chosen.route.evidenceRef ? [input.chosen.route.evidenceRef] : []),
  ]);

  const recommendationId = treasuryRecommendationIdFor(input.seed);
  const intent = buildTreasuryRecommendationIntent({
    actorId: input.actorId,
    recommendationId,
    institutionId: input.institutionAccountId,
    sourceAccountRef: input.sourceTreasuryAccountId,
    destinationAccountRef: input.destinationTreasuryAccountId,
    amountMinor: input.shortfallMinor,
    currency: input.currency,
    narrative: input.chosen.narrative,
    requestedAt: input.state.asOf,
  });

  return Object.freeze({
    recommendationId,
    institutionId: input.state.institutionId,
    kind: RECOMMENDATION_KINDS.FUND_LIQUIDITY,
    proposedAction: `Transfer ${input.shortfallMinor} minor units of ${input.currency} via ${input.chosen.route.routeId}`,
    expectedBenefitMinor: input.chosen.estimatedBenefitMinor,
    estimatedCostsMinor: input.chosen.estimatedCostMinor,
    risks: Object.freeze([...input.chosen.risks]),
    evidenceRefs,
    assumptions: Object.freeze([
      Object.freeze({ key: 'simulation_only', value: 'true' }),
      Object.freeze({ key: 'route_price_class', value: input.chosen.route.priceClassification }),
      Object.freeze({ key: 'verified_available_enforced', value: 'true' }),
    ]),
    confidenceBps: input.uncertainty.confidenceBps,
    uncertainty: input.uncertainty,
    alternatives: Object.freeze(input.alternatives.map((row) => Object.freeze({ ...row }))),
    requiredAuthorization: 'BOTH',
    expiresAt: input.expiresAt,
    grantsExecutionAuthority: false,
    heliosMayNotExecute: true,
    createdAt: input.state.asOf,
    disposition: RECOMMENDATION_DISPOSITIONS.PENDING,
    intentTemplate: intent,
  });
}

export function expireRecommendation(
  recommendation: TreasuryRecommendation,
  at: UtcInstant,
): TreasuryRecommendation {
  if (Date.parse(at) < Date.parse(recommendation.expiresAt)) {
    return recommendation;
  }
  return Object.freeze({
    ...recommendation,
    disposition: RECOMMENDATION_DISPOSITIONS.EXPIRED,
    intentTemplate: null,
  });
}