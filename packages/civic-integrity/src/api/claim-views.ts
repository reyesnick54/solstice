import type { Claim, ClaimStatus } from '../status/status.ts';

/** Public gate-visible status: last status sealed by a gate decision, else PROPOSED. */
export function gateVisibleClaimStatus(claim: Claim): ClaimStatus {
  let gateStatus: ClaimStatus = 'PROPOSED';
  for (const record of claim.statusHistory) {
    if (record.gateDecisionRef !== null) {
      gateStatus = record.status;
    }
  }
  return gateStatus;
}

export function intakeClaimStatus(claim: Claim): ClaimStatus {
  return claim.status;
}