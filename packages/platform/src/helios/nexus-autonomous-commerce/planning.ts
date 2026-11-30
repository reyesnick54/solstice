import type { CommercialMandate, EconomicOpportunityAssessment, NegotiationPreferences } from './types.ts';

export type CommercialPlanVerdict =
  | { readonly consistent: true }
  | { readonly consistent: false; readonly reasons: readonly string[] };

export function assessOpportunityAgainstMandates(input: {
  readonly assessment: EconomicOpportunityAssessment;
  readonly preferences: NegotiationPreferences;
  readonly mandate: CommercialMandate;
  readonly principalObjectives: readonly string[];
}): CommercialPlanVerdict {
  const reasons: string[] = [];
  if (input.mandate.revoked) {
    reasons.push('MANDATE_REVOKED');
  }
  if (input.assessment.expectedCostMinor > input.mandate.aggregateSpendingLimitMinor) {
    reasons.push('MANDATE_AGGREGATE_LIMIT');
  }
  if (input.assessment.expectedCostMinor > input.preferences.maximumApprovedExpenditureMinor) {
    reasons.push('PREFERENCE_MAX_EXPENDITURE');
  }
  if (
    input.mandate.permittedCounterpartyRefs.length > 0 &&
    !input.mandate.permittedCounterpartyRefs.includes(input.assessment.providerIdentityRef)
  ) {
    reasons.push('MANDATE_COUNTERPARTY_SCOPE');
  }
  const objectiveMatch = input.principalObjectives.some((obj) =>
    input.assessment.commercialObjective.toLowerCase().includes(obj.toLowerCase().slice(0, 8)),
  );
  if (!objectiveMatch && input.principalObjectives.length > 0) {
    reasons.push('OBJECTIVE_MISMATCH');
  }
  if (reasons.length > 0) {
    return Object.freeze({ consistent: false, reasons: Object.freeze(reasons) });
  }
  return Object.freeze({ consistent: true });
}