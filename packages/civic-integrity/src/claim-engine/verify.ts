import type { EvidenceRecord } from '@solstice/evidence';

import { claimProposalBatchLeafDigest } from '../codec/hash.ts';
import { verifyCivicEvidenceBatchInclusion, type CivicMerkleInclusionProof } from '../evidence/merkle.ts';
import type { CivicAnchoredClaimProposalBatch } from './batch.ts';
import type { ClaimEngineOutputRecord } from './records.ts';
import { CIP_CLAIM_PROPOSAL_BATCH_SCHEMA } from './records.ts';

export type ClaimEngineInclusionVerification = Readonly<{
  readonly ok: boolean;
  readonly code:
    | 'OK'
    | 'BATCH_ROOT_MISMATCH'
    | 'VAULT_RECORD_MISSING'
    | 'VAULT_HASH_MISMATCH'
    | 'PROOF_INVALID'
    | 'RECORD_DIGEST_MISMATCH';
}>;

export function verifyClaimEngineRecordInclusion(input: {
  readonly record: ClaimEngineOutputRecord;
  readonly proof: CivicMerkleInclusionProof;
  readonly anchored: CivicAnchoredClaimProposalBatch;
  readonly vaultRecord: EvidenceRecord;
  readonly onChainSchemaId?: string;
}): ClaimEngineInclusionVerification {
  const leafMatchesRecord = input.anchored.leafDigests.some((_, leafIndex) => {
    const expected = claimProposalBatchLeafDigest({
      batchId: input.anchored.batchId,
      leafIndex: BigInt(leafIndex),
      recordDigest: input.record.recordDigest,
    });
    return expected === input.proof.leafDigest;
  });
  if (!leafMatchesRecord) {
    return Object.freeze({ ok: false, code: 'RECORD_DIGEST_MISMATCH' });
  }
  const batchPayload = input.vaultRecord.payload as {
    readonly batchId: string;
    readonly batchRoot: string;
  };
  if (input.vaultRecord.kind !== CIP_CLAIM_PROPOSAL_BATCH_SCHEMA) {
    return Object.freeze({ ok: false, code: 'VAULT_RECORD_MISSING' });
  }
  if (batchPayload.batchRoot !== input.anchored.batchRoot) {
    return Object.freeze({ ok: false, code: 'BATCH_ROOT_MISMATCH' });
  }
  if (input.vaultRecord.recordSha256 !== input.anchored.vaultRecordHash) {
    return Object.freeze({ ok: false, code: 'VAULT_HASH_MISMATCH' });
  }
  const sortedLeaves = Object.freeze([...input.anchored.leafDigests].sort((a, b) => a.localeCompare(b)));
  if (!verifyCivicEvidenceBatchInclusion(input.anchored.batchRoot, input.proof, sortedLeaves)) {
    return Object.freeze({ ok: false, code: 'PROOF_INVALID' });
  }
  if (input.onChainSchemaId && input.onChainSchemaId !== CIP_CLAIM_PROPOSAL_BATCH_SCHEMA) {
    return Object.freeze({ ok: false, code: 'VAULT_RECORD_MISSING' });
  }
  return Object.freeze({ ok: true, code: 'OK' });
}