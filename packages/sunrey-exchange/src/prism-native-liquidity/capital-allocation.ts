import type { MarketMakingCapitalAllocation } from './types.ts';

export function validateCapitalAllocation(
  allocation: MarketMakingCapitalAllocation,
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (!allocation.humanApprovalRef || !allocation.legalAuthorizationRef) {
    return { ok: false, reason: 'MISSING_HUMAN_OR_LEGAL_APPROVAL' };
  }
  if (allocation.treasuryCommitmentMinor > allocation.capitalLimitMinor) {
    return { ok: false, reason: 'EXCEEDS_CAPITAL_LIMIT' };
  }
  if (allocation.riskConstraintRefs.length === 0) {
    return { ok: false, reason: 'MISSING_RISK_CONSTRAINTS' };
  }
  return { ok: true };
}

export function capitalAllocationActive(allocation: MarketMakingCapitalAllocation): boolean {
  return allocation.active && validateCapitalAllocation(allocation).ok;
}