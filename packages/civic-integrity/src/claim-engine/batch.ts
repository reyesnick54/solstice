import type { EvidenceVault, EvidenceRecord } from '@solstice/evidence';

import { claimProposalBatchLeafDigest } from '../codec/hash.ts';
import {
  civicEvidenceBatchRoot,
  civicEvidenceBatchInclusionProof,
  stableLeafOrder,
  type CivicMerkleInclusionProof,
} from '../evidence/merkle.ts';
import type { ClaimEngineOutputRecord } from './records.ts';
import { CIP_CLAIM_PROPOSAL_BATCH_SCHEMA } from './records.ts';

export const CIP_CLAIM_PROPOSAL_ANCHOR_SCHEMA = CIP_CLAIM_PROPOSAL_BATCH_SCHEMA;

export type CivicAnchoredClaimProposalBatch = Readonly<{
  readonly batchId: string;
  readonly batchRoot: string;
  readonly vaultRecordHash: string;
  readonly schemaId: typeof CIP_CLAIM_PROPOSAL_BATCH_SCHEMA;
  readonly purpose: string;
  readonly anchoredAtUtc: string;
  readonly leafDigests: readonly string[];
}>;

export function civicClaimProposalAnchorPurpose(batchId: string): string {
  return `cip.claim_proposal.batch.anchor:${batchId}`;
}

export function batchClaimEngineOutputs(input: {
  readonly batchId: string;
  readonly records: readonly ClaimEngineOutputRecord[];
  readonly vault: EvidenceVault;
}): Readonly<{
  readonly anchored: CivicAnchoredClaimProposalBatch;
  readonly vaultRecord: EvidenceRecord;
  readonly inclusionProofs: ReadonlyMap<string, CivicMerkleInclusionProof>;
}> {
  for (const record of input.records) {
    input.vault.seal(record.vaultKind, record.vaultPayload);
  }

  const ordered = stableLeafOrder(input.records, (record) => record.recordDigest);
  const leafDigests = ordered.map((record, leafIndex) =>
    claimProposalBatchLeafDigest({
      batchId: input.batchId,
      leafIndex: BigInt(leafIndex),
      recordDigest: record.recordDigest,
    }),
  );
  const batchRoot = civicEvidenceBatchRoot(leafDigests);
  const batchPayload = Object.freeze({
    batchId: input.batchId,
    batchRoot,
    leafCount: leafDigests.length,
    schemaVersion: CIP_CLAIM_PROPOSAL_BATCH_SCHEMA,
  });
  const vaultRecord = input.vault.seal(CIP_CLAIM_PROPOSAL_BATCH_SCHEMA, batchPayload);
  const inclusionProofs = new Map<string, CivicMerkleInclusionProof>();
  for (const leaf of leafDigests) {
    const proof = civicEvidenceBatchInclusionProof(leafDigests, leaf);
    if (proof) {
      inclusionProofs.set(leaf, proof);
    }
  }
  const anchored = Object.freeze({
    batchId: input.batchId,
    batchRoot,
    vaultRecordHash: vaultRecord.recordSha256,
    schemaId: CIP_CLAIM_PROPOSAL_BATCH_SCHEMA,
    purpose: civicClaimProposalAnchorPurpose(input.batchId),
    anchoredAtUtc: vaultRecord.sealedAt,
    leafDigests: Object.freeze(leafDigests),
  });
  return Object.freeze({ anchored, vaultRecord, inclusionProofs });
}