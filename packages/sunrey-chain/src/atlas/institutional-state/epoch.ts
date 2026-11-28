import { ATLAS_CHAIN_INTEGRITY_DISCLAIMER } from './constants.ts';
import { assertInstitutionalStateCommitment } from './commitment.ts';
import type { EpochConsistencyResult, InstitutionalStateCommitment } from './types.ts';

export function verifyHistoricalStateCommitment(
  commitment: InstitutionalStateCommitment,
  previous: InstitutionalStateCommitment | null,
): { readonly valid: boolean; readonly reasons: readonly string[] } {
  const reasons: string[] = [];
  if (!assertInstitutionalStateCommitment(commitment)) {
    reasons.push('COMMITMENT_TAMPERED');
  }
  if (commitment.previousCommitmentRef === null) {
    if (previous !== null) {
      reasons.push('UNEXPECTED_PREVIOUS_REF');
    }
  } else if (previous === null) {
    reasons.push('MISSING_PREVIOUS_COMMITMENT');
  } else if (previous.commitmentHash !== commitment.previousCommitmentRef) {
    reasons.push('PREVIOUS_REF_MISMATCH');
  } else if (!assertInstitutionalStateCommitment(previous)) {
    reasons.push('PREVIOUS_COMMITMENT_TAMPERED');
  }
  return Object.freeze({ valid: reasons.length === 0, reasons: Object.freeze(reasons) });
}

export function verifyEpochConsistency(
  earlier: InstitutionalStateCommitment,
  later: InstitutionalStateCommitment,
): EpochConsistencyResult {
  const reasons: string[] = [];
  if (earlier.institutionId !== later.institutionId) {
    reasons.push('INSTITUTION_MISMATCH');
  }
  if (later.stateEpoch <= earlier.stateEpoch) {
    reasons.push('EPOCH_NOT_ADVANCING');
  }
  if (later.previousCommitmentRef !== earlier.commitmentHash) {
    reasons.push('EPOCH_CHAIN_BREAK');
  }
  if (earlier.snapshotId === later.snapshotId) {
    reasons.push('DUPLICATE_SNAPSHOT_ID');
  }
  return Object.freeze({
    consistent: reasons.length === 0,
    reasons: Object.freeze(reasons),
    disclaimer: ATLAS_CHAIN_INTEGRITY_DISCLAIMER,
  });
}