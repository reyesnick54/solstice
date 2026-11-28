import type { SpendabilityDecision } from './types.ts';

/**
 * Helios planning read port — consumes approved spendability facts only.
 * Does not grant Helios ledger, Kernel, or Execution Authority mutation paths.
 */
export type HeliosSpendabilityPlanningFact = {
  readonly decisionId: string;
  readonly accountRef: string;
  readonly currency: string;
  readonly verifiedEligibleAmountMinor: bigint;
  readonly status: SpendabilityDecision['status'];
  readonly decisionExpiresAt: string;
  readonly readOnly: true;
  readonly heliosMayNotMutateFinancialState: true;
};

export function toHeliosPlanningFact(decision: SpendabilityDecision): HeliosSpendabilityPlanningFact | null {
  if (decision.status !== 'APPROVED' && decision.status !== 'PARTIALLY_APPROVED') {
    return null;
  }
  return Object.freeze({
    decisionId: decision.decisionId,
    accountRef: decision.accountRef,
    currency: decision.currency,
    verifiedEligibleAmountMinor: decision.verifiedEligibleAmountMinor,
    status: decision.status,
    decisionExpiresAt: decision.decisionExpiresAt,
    readOnly: true,
    heliosMayNotMutateFinancialState: true,
  });
}