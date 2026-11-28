import type { UtcInstant } from '../../../domain/src/time.ts';
import { evidenceIsStale, resolveFreshnessPolicy, type FreshnessPolicyKey } from './freshness-policies.ts';
import { reason } from './reason-codes.ts';
import type { AgentSpendLimits, SpendabilityDecision, SpendabilityRequest } from './types.ts';
import type { InstitutionalAccountFinancialView } from './types.ts';

export type ReevaluationInput = {
  readonly priorDecision: SpendabilityDecision;
  readonly request: SpendabilityRequest;
  readonly view: InstitutionalAccountFinancialView;
  readonly agentLimits: AgentSpendLimits | null;
  readonly now: UtcInstant;
  readonly freshnessKey: FreshnessPolicyKey;
  readonly accountType: string;
  readonly counterpartyRef: string;
  readonly quoteExpiresAt: UtcInstant | null;
  readonly policyVersion: string;
  readonly reservationStillValid: boolean;
};

export type ReevaluationResult =
  | { readonly outcome: 'PROCEED'; readonly decision: SpendabilityDecision }
  | { readonly outcome: 'REJECT'; readonly reasons: readonly ReturnType<typeof reason>[] };

export function reevaluateBeforeExecution(input: ReevaluationInput): ReevaluationResult {
  const reasons = [];
  const policy = resolveFreshnessPolicy(input.freshnessKey, input.accountType);

  if (Date.parse(input.now) >= Date.parse(input.priorDecision.decisionExpiresAt)) {
    reasons.push(reason('DECISION_EXPIRED', 'Prior spendability decision has expired'));
  }

  if (evidenceIsStale(input.view.evidenceObservedAt, input.now, policy.maxAgeMs)) {
    reasons.push(reason('EVIDENCE_STALE', 'Financial evidence became stale before execution'));
  }

  if (input.agentLimits?.mandateRevoked) {
    reasons.push(reason('AGENT_MANDATE_REVOKED', 'Mandate was revoked before execution'));
  }

  if (input.counterpartyRef !== input.request.counterpartyRef) {
    reasons.push(reason('COUNTERPARTY_INELIGIBLE', 'Counterparty changed since spendability assessment'));
  }

  if (input.quoteExpiresAt && Date.parse(input.now) >= Date.parse(input.quoteExpiresAt)) {
    reasons.push(reason('REQUEST_EXPIRED', 'Quote expired before execution'));
  }

  if (input.policyVersion !== input.priorDecision.policyVersion) {
    reasons.push(reason('EXECUTION_REEVALUATION_FAILED', 'Institutional policy version changed'));
  }

  if (!input.reservationStillValid && input.priorDecision.reservationRequirements.required) {
    reasons.push(reason('RESERVATION_CONFLICT', 'Required reservation is no longer valid'));
  }

  if (input.view.verifiedAvailableMinor < input.priorDecision.verifiedEligibleAmountMinor) {
    reasons.push(reason('INSUFFICIENT_AVAILABLE_BALANCE', 'Funds became unavailable before execution'));
  }

  if (reasons.length > 0) {
    return Object.freeze({ outcome: 'REJECT', reasons: Object.freeze(reasons) });
  }

  return Object.freeze({ outcome: 'PROCEED', decision: input.priorDecision });
}