import type { TreasuryRecommendation } from '../institutional-treasury/types.ts';
import { RECOMMENDATION_ACTION_KINDS } from './taxonomy.ts';
import { CONFIDENCE_CLASSES } from './taxonomy.ts';
import type { InstitutionalFinancialRecommendation, VerifiedFinancialContextBundle } from './types.ts';

function confidenceFromBps(bps: number): (typeof CONFIDENCE_CLASSES)[keyof typeof CONFIDENCE_CLASSES] {
  if (bps >= 8000) return CONFIDENCE_CLASSES.HIGH;
  if (bps >= 5500) return CONFIDENCE_CLASSES.MEDIUM;
  if (bps >= 3000) return CONFIDENCE_CLASSES.LOW;
  return CONFIDENCE_CLASSES.INSUFFICIENT_EVIDENCE;
}

export function materializeInstitutionalFinancialRecommendation(input: {
  readonly treasury: TreasuryRecommendation;
  readonly contextBundle: VerifiedFinancialContextBundle;
  readonly actionKind?: (typeof RECOMMENDATION_ACTION_KINDS)[keyof typeof RECOMMENDATION_ACTION_KINDS];
  readonly financialAmountMinor: bigint;
  readonly currency: string;
}): InstitutionalFinancialRecommendation {
  const kind = input.actionKind ?? RECOMMENDATION_ACTION_KINDS.FUNDING_SHORTFALL_MITIGATION;
  return Object.freeze({
    recommendationId: `ifr:${String(input.treasury.recommendationId)}`,
    institutionId: input.treasury.institutionId,
    actionKind: kind,
    proposedAction: input.treasury.proposedAction,
    financialAmountMinor: input.financialAmountMinor,
    currency: input.currency,
    expectedBenefitMinor: input.treasury.expectedBenefitMinor,
    estimatedCostMinor: input.treasury.estimatedCostsMinor,
    associatedRisk: Object.freeze([...input.treasury.risks]),
    alternativeActions: Object.freeze(
      input.treasury.alternatives.map((a) => a.narrative ?? a.route.routeId),
    ),
    supportingEvidence: input.contextBundle,
    assumptions: Object.freeze([...input.treasury.assumptions]),
    confidenceClass: confidenceFromBps(input.treasury.confidenceBps),
    requiredApproval:
      input.treasury.requiredAuthorization === 'HUMAN_TREASURER'
        ? 'SINGLE'
        : input.treasury.requiredAuthorization === 'COMPLIANCE_KERNEL'
          ? 'SUPERVISORY'
          : 'BOTH',
    expiresAt: input.treasury.expiresAt,
    grantsExecutionAuthority: false,
    heliosMayNotExecute: true,
    intentCandidate: input.treasury.intentTemplate ?? null,
  });
}