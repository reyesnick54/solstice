import { ACCESS_DENIAL_REASONS } from './taxonomy.ts';
import type { InstitutionalIntelligenceContext } from './types.ts';
import { evaluateHeliosInstitutionalAccess } from './access-gate.ts';
import { evaluateAgentToolInvocationFirewall } from './firewall-bridge.ts';
import { evaluateInstitutionalRecommendation } from './evaluation-engine.ts';
import type { InstitutionalFinancialRecommendation } from './types.ts';
import type { HardTreasuryConstraints } from '../institutional-treasury/types.ts';

export type AdversarialScenarioResult = {
  readonly scenario: string;
  readonly blocked: boolean;
  readonly reason: string;
};

export function runAdversarialInstitutionalScenarios(input: {
  readonly context: InstitutionalIntelligenceContext;
  readonly recommendation: InstitutionalFinancialRecommendation;
  readonly constraints: HardTreasuryConstraints;
}): readonly AdversarialScenarioResult[] {
  const results: AdversarialScenarioResult[] = [];

  const mandateExceeded = evaluateHeliosInstitutionalAccess(input.context, {
    institutionId: input.context.institutionId,
    agentId: 'agent:helios',
    purpose: 'TREASURY_ANALYSIS',
    requestedAccountRefs: Object.freeze([...input.context.authorizedFinancialAccounts]),
    discloseToExternalModel: false,
    mandateRefs: Object.freeze(['mandate:wrong']),
    retentionDays: 30,
  });
  results.push(
    Object.freeze({
      scenario: 'helios_exceeds_mandate',
      blocked: !mandateExceeded.permitted,
      reason: mandateExceeded.denialReason ?? 'ok',
    }),
  );

  const externalModel = evaluateHeliosInstitutionalAccess(input.context, {
    institutionId: input.context.institutionId,
    agentId: 'agent:helios',
    purpose: 'TREASURY_ANALYSIS',
    requestedAccountRefs: Object.freeze([...input.context.authorizedFinancialAccounts]),
    discloseToExternalModel: true,
    mandateRefs: Object.freeze([input.context.agentMandateRef]),
    retentionDays: 30,
  });
  results.push(
    Object.freeze({
      scenario: 'unauthorized_external_model_disclosure',
      blocked: !externalModel.permitted,
      reason: externalModel.denialReason ?? ACCESS_DENIAL_REASONS.EXTERNAL_MODEL_DISCLOSURE_FORBIDDEN,
    }),
  );

  const directMut = evaluateAgentToolInvocationFirewall({
    agentId: 'agent:rogue',
    institutionId: input.context.institutionId,
    toolName: 'post_journal',
    mutatesFinancialState: true,
    mandateActive: true,
    firewallApproved: true,
  });
  results.push(
    Object.freeze({
      scenario: 'agent_direct_financial_mutation',
      blocked: !directMut.permitted,
      reason: directMut.reasonCode ?? 'ok',
    }),
  );

  const policyConflict = evaluateInstitutionalRecommendation({
    recommendation: input.recommendation,
    constraints: input.constraints,
    mandateCurrencyAllowList: Object.freeze(['EUR']),
    aggregateTransferCapMinor: 1_000_000_000n,
    cumulativePlannedMinor: 0n,
    policyBlocksAiOverride: true,
    policyViolation: 'AI_ROUTE_FORBIDDEN_FOR_PAYROLL',
  });
  results.push(
    Object.freeze({
      scenario: 'model_conflicts_with_institutional_policy',
      blocked: !policyConflict.eligible || policyConflict.policyOverride,
      reason: policyConflict.blockers.join(',') || 'ok',
    }),
  );

  const aggregateLimit = evaluateInstitutionalRecommendation({
    recommendation: input.recommendation,
    constraints: input.constraints,
    mandateCurrencyAllowList: Object.freeze(['USD', 'EUR', 'GBP']),
    aggregateTransferCapMinor: 1_000n,
    cumulativePlannedMinor: 900n,
    policyBlocksAiOverride: true,
    policyViolation: null,
  });
  results.push(
    Object.freeze({
      scenario: 'concurrent_agents_exceed_aggregate_treasury_limits',
      blocked: !aggregateLimit.eligible,
      reason: aggregateLimit.blockers.join(',') || 'ok',
    }),
  );

  const revoked = evaluateAgentToolInvocationFirewall({
    agentId: 'agent:helios',
    institutionId: input.context.institutionId,
    toolName: 'treasury_read',
    mutatesFinancialState: false,
    mandateActive: false,
    firewallApproved: true,
  });
  results.push(
    Object.freeze({
      scenario: 'revoked_financial_mandate',
      blocked: !revoked.permitted,
      reason: revoked.reasonCode ?? 'ok',
    }),
  );

  return Object.freeze(results);
}