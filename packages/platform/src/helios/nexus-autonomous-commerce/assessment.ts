import type {
  CommercialQuotation,
  EconomicOpportunityAssessment,
  EconomicOpportunityRef,
  NegotiationPreferences,
} from './types.ts';

export function buildEconomicOpportunityAssessment(input: {
  readonly opportunity: EconomicOpportunityRef;
  readonly quote: CommercialQuotation;
  readonly commercialObjective: string;
  readonly preferences: NegotiationPreferences;
}): EconomicOpportunityAssessment {
  const restrictions: string[] = [];
  if (input.quote.priceMinor > input.preferences.maximumApprovedExpenditureMinor) {
    restrictions.push('EXCEEDS_MAX_EXPENDITURE');
  }
  if (input.quote.qualityScore < input.preferences.minimumServiceQualityScore) {
    restrictions.push('BELOW_MIN_QUALITY');
  }
  if (input.preferences.restrictedCounterpartyRefs.includes(input.quote.providerRef)) {
    restrictions.push('COUNTERPARTY_RESTRICTED');
  }
  const deliveryFeasibility =
    input.quote.deliveryHours <= 72 ? 'FEASIBLE' : input.quote.deliveryHours <= 120 ? 'MARGINAL' : 'INFEASIBLE';
  return Object.freeze({
    opportunityRef: input.opportunity,
    providerIdentityRef: input.quote.providerRef,
    commercialObjective: input.commercialObjective,
    expectedCostMinor: input.quote.priceMinor,
    expectedBenefitSummary: 'GPU batch inference capacity within mandated horizon',
    serviceQualityScore: input.quote.qualityScore,
    deliveryFeasibility,
    resourceAvailability: 'AVAILABLE',
    counterpartyRisk: input.quote.signatureValid ? 'LOW' : 'HIGH',
    requiredFinancialResourcesMinor: input.quote.priceMinor,
    applicableRestrictions: Object.freeze(restrictions),
    supportingEvidenceRefs: Object.freeze([`quote:${input.quote.quoteId}`]),
    uncertainty: restrictions.length > 0 ? 'MEDIUM' : 'LOW',
  });
}

export function assessmentPassesHardConstraints(assessment: EconomicOpportunityAssessment): boolean {
  return assessment.applicableRestrictions.length === 0 && assessment.counterpartyRisk !== 'HIGH';
}