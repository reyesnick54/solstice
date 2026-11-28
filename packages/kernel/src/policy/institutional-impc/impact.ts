import type { InstitutionalPolicyManifest, PolicyImpactChange, PolicyImpactReport } from './types.ts';

function listChange(
  category: PolicyImpactChange['category'],
  before: readonly string[],
  after: readonly string[],
): PolicyImpactChange[] {
  const beforeSet = new Set(before);
  const afterSet = new Set(after);
  const changes: PolicyImpactChange[] = [];
  for (const value of afterSet) {
    if (!beforeSet.has(value)) {
      changes.push({
        category,
        description: `Added ${value}`,
        before: 'absent',
        after: value,
      });
    }
  }
  for (const value of beforeSet) {
    if (!afterSet.has(value)) {
      changes.push({
        category,
        description: `Removed ${value}`,
        before: value,
        after: 'absent',
      });
    }
  }
  return changes;
}

export function analyzePolicyImpact(
  before: InstitutionalPolicyManifest,
  after: InstitutionalPolicyManifest,
): PolicyImpactReport {
  const changes: PolicyImpactChange[] = [
    ...listChange('PERMITTED_TRANSACTION_TYPES', before.authorizedFinancialActions, after.authorizedFinancialActions),
    ...listChange('SETTLEMENT_ELIGIBILITY', before.authorizedSettlementRails, after.authorizedSettlementRails),
    ...listChange('JURISDICTIONAL_AVAILABILITY', before.applicableJurisdictions, after.applicableJurisdictions),
    ...listChange('EVIDENCE_REQUIREMENTS', before.requiredEvidenceStandards, after.requiredEvidenceStandards),
  ];

  for (const limit of after.transactionLimits) {
    const prev = before.transactionLimits.find((l) => l.limitId === limit.limitId);
    if (!prev || prev.maxMinorUnits !== limit.maxMinorUnits) {
      changes.push({
        category: 'SPENDING_LIMITS',
        description: limit.limitId,
        before: prev?.maxMinorUnits ?? 'none',
        after: limit.maxMinorUnits,
      });
    }
  }

  for (const rule of after.agentAuthorizationRules) {
    const prev = before.agentAuthorizationRules.find((r) => r.qualification === rule.qualification);
    if (!prev || prev.capability !== rule.capability) {
      changes.push({
        category: 'AGENT_PERMISSIONS',
        description: rule.qualification,
        before: prev?.capability ?? 'none',
        after: rule.capability,
      });
    }
  }

  for (const restriction of after.counterpartyRestrictions) {
    const prev = before.counterpartyRestrictions.find((r) => r.restrictionId === restriction.restrictionId);
    if (!prev || prev.blockUnknownCounterparties !== restriction.blockUnknownCounterparties) {
      changes.push({
        category: 'COUNTERPARTY_RESTRICTIONS',
        description: restriction.restrictionId,
        before: String(prev?.blockUnknownCounterparties ?? 'none'),
        after: String(restriction.blockUnknownCounterparties),
      });
    }
  }

  return Object.freeze({
    policyId: after.policyId,
    fromVersion: before.policyVersion,
    toVersion: after.policyVersion,
    changes: Object.freeze(changes),
  });
}