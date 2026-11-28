import type { UtcInstant } from '../../../domain/src/time.ts';
import type { AgentConsequentialActionRequest } from './types.ts';

export type InstitutionalPolicyPort = {
  evaluate(input: {
    readonly institutionId: string;
    readonly jurisdiction: string;
    readonly economicActionType: string;
    readonly now: UtcInstant;
  }): { readonly permitted: boolean; readonly policyRef: string };
};

export type SpendabilityAssessmentPort = {
  assess(input: {
    readonly request: AgentConsequentialActionRequest;
    readonly now: UtcInstant;
  }): { readonly status: 'APPROVED' | 'PARTIALLY_APPROVED' | 'REJECTED' | 'DEFERRED'; readonly decisionId: string };
};

export type AccountAuthorizationPort = {
  authorize(input: {
    readonly accountRef: string;
    readonly principalId: string;
    readonly institutionId: string;
  }): { readonly ok: boolean };
};

export type FraudControlPort = {
  isBlocked(request: AgentConsequentialActionRequest): boolean;
};

export type RiskHintPort = {
  evaluate(request: AgentConsequentialActionRequest, now: UtcInstant): 'ALLOW_SIMULATION' | 'REQUIRE_REVIEW' | 'BLOCK';
};

export type JurisdictionPort = {
  isPermitted(jurisdiction: string, economicActionType: string): boolean;
};

/** Helios remains intelligence-only — never grants Execution Authority. */
export type HeliosInsightPort = {
  readonly grantsExecutionAuthority: false;
  summarizeForRisk(input: { readonly accountRef: string; readonly horizon: string }): Promise<{
    readonly insightId: string;
    readonly recommendationClass: string;
    readonly grantsExecutionAuthority: false;
  }>;
};

export type AgentFirewallEvaluationPorts = {
  readonly institutionalPolicy?: InstitutionalPolicyPort;
  readonly spendability?: SpendabilityAssessmentPort;
  readonly accountAuthorization?: AccountAuthorizationPort;
  readonly fraudControls?: FraudControlPort;
  readonly risk?: RiskHintPort;
  readonly jurisdiction?: JurisdictionPort;
  readonly helios?: HeliosInsightPort;
};