import type { Clock } from '../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../evidence/src/vault.ts';
import {
  CROSS_RAIL_FUNDING_EVIDENCE_KIND,
  CROSS_RAIL_SETTLEMENT_EVIDENCE_KIND,
} from './constants.ts';
import type { FundingEligibilityDecision, FundingFinalityEvidence } from './types.ts';

export function sealFundingEligibilityDecision(
  vault: EvidenceVault,
  clock: Clock,
  decisions: readonly FundingEligibilityDecision[],
  fundingEvidenceId: string,
): { readonly evidenceId: string } {
  const sealed = vault.seal(CROSS_RAIL_SETTLEMENT_EVIDENCE_KIND, {
    fundingEvidenceId,
    decisions,
    observedAt: clock.now(),
  });
  return { evidenceId: sealed.evidenceId };
}

export function sealFundingFinalityEvidence(
  vault: EvidenceVault,
  clock: Clock,
  evidence: FundingFinalityEvidence,
): { readonly evidenceId: string } {
  const sealed = vault.seal(CROSS_RAIL_FUNDING_EVIDENCE_KIND, {
    ...evidence,
    confirmedAmountMinor: evidence.confirmedAmountMinor.toString(),
    sealedAt: clock.now(),
  });
  return { evidenceId: sealed.evidenceId };
}