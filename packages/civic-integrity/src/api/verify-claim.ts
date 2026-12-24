import { compareCodeUnits } from '../verification/fixed.ts';
import { civicEvidenceBatchInclusionProof } from '../evidence/merkle.ts';
import { claimProposalBatchLeafDigest } from '../codec/hash.ts';
import { verifyClaimEngineRecordInclusion } from '../claim-engine/verify.ts';
import type { CivicApiRuntime } from './runtime-ports.ts';

export type VerifyClaimOfflineResult = Readonly<{
  readonly claimId: string;
  readonly ok: boolean;
  readonly recordDigest: string | null;
  readonly batchRoot: string | null;
  readonly reason: string | null;
}>;

export function verifyClaimOffline(claimId: string, runtime: CivicApiRuntime): VerifyClaimOfflineResult {
  const record = runtime.listClaims().find((row) => row.claimId === claimId);
  if (!record) {
    return Object.freeze({ claimId, ok: false, recordDigest: null, batchRoot: null, reason: 'claim_not_in_fixture' });
  }
  const anchored = runtime.claimPipeline.anchoredBatch;
  const stableIndex = [...runtime.claimPipeline.records]
    .sort((a, b) => compareCodeUnits(a.recordDigest, b.recordDigest))
    .findIndex((row) => row.recordId === record.recordId);
  if (stableIndex < 0) {
    return Object.freeze({
      claimId,
      ok: false,
      recordDigest: record.recordDigest,
      batchRoot: anchored.batchRoot,
      reason: 'record_not_in_batch',
    });
  }
  const leafDigest = claimProposalBatchLeafDigest({
    batchId: anchored.batchId,
    leafIndex: BigInt(stableIndex),
    recordDigest: record.recordDigest,
  });
  const proof = civicEvidenceBatchInclusionProof(anchored.leafDigests, leafDigest);
  if (!proof) {
    return Object.freeze({
      claimId,
      ok: false,
      recordDigest: record.recordDigest,
      batchRoot: anchored.batchRoot,
      reason: 'inclusion_proof_missing',
    });
  }
  const batchVault = runtime.claimPipeline.vault
    .list()
    .find((row) => row.recordSha256 === anchored.vaultRecordHash);
  if (!batchVault) {
    return Object.freeze({
      claimId,
      ok: false,
      recordDigest: record.recordDigest,
      batchRoot: anchored.batchRoot,
      reason: 'vault_batch_missing',
    });
  }
  const verified = verifyClaimEngineRecordInclusion({
    record,
    proof,
    anchored,
    vaultRecord: batchVault,
    onChainSchemaId: 'cip.claim_proposal_batch.v1',
  });
  return Object.freeze({
    claimId,
    ok: verified.ok,
    recordDigest: record.recordDigest,
    batchRoot: anchored.batchRoot,
    reason: verified.ok ? null : verified.code,
  });
}