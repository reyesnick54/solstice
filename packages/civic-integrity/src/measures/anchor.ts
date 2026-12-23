/** EvidenceAnchor payloads for methodology board decisions (ADR-0053 L5, ADR-0056). */

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { civicEvidenceBatchRoot } from '../evidence/merkle.ts';
import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

export const CIVIC_BOARD_DECISIONS_ANCHOR_SCHEMA = 'sunrey.civic_integrity.board_decisions.v1' as const;

export type CivicAnchoredBoardDecisionsBatch = Readonly<{
  readonly batchId: string;
  readonly batchRoot: string;
  readonly vaultRecordHash: string;
  readonly purpose: string;
  readonly schemaId: typeof CIVIC_BOARD_DECISIONS_ANCHOR_SCHEMA;
  readonly anchoredAtUtc: string;
}>;

export function civicBoardDecisionsAnchorPurpose(batchId: string): string {
  return `cip.board_decisions.batch.anchor:${batchId}`;
}

export function boardDecisionBatchLeafDigest(input: {
  readonly batchId: string;
  readonly leafIndex: bigint;
  readonly decisionDigest: string;
}): string {
  const payload = Buffer.concat([
    encodeString(input.batchId),
    encodeU64(input.leafIndex),
    encodeString(input.decisionDigest),
  ]);
  return civicDomainDigest('sunrey/civic/board_decisions_batch_leaf/v1', payload);
}

export function buildBoardDecisionsAnchorBatch(input: {
  readonly batchId: string;
  readonly decisionDigests: readonly string[];
  readonly vaultRecordHash: string;
  readonly anchoredAtUtc: string;
}): CivicAnchoredBoardDecisionsBatch {
  const ordered = [...input.decisionDigests].sort((a, b) => a.localeCompare(b));
  const leaves = ordered.map((decisionDigest, leafIndex) =>
    boardDecisionBatchLeafDigest({
      batchId: input.batchId,
      leafIndex: BigInt(leafIndex),
      decisionDigest,
    }),
  );
  const batchRoot = civicEvidenceBatchRoot(leaves);
  const batchRecordDigest = civicRecordDigest('sunrey/civic/board_decisions_batch/v1', {
    batchId: input.batchId,
    batchRoot,
    leafCount: leaves.length,
  });
  const vaultRecordHash = input.vaultRecordHash.length > 0 ? input.vaultRecordHash : batchRecordDigest;
  return Object.freeze({
    batchId: input.batchId,
    batchRoot,
    vaultRecordHash,
    schemaId: CIVIC_BOARD_DECISIONS_ANCHOR_SCHEMA,
    purpose: civicBoardDecisionsAnchorPurpose(input.batchId),
    anchoredAtUtc: input.anchoredAtUtc,
  });
}

/** Payload for the EvidenceAnchor transaction (vault_record_hash, schema_id, purpose). */
export function boardDecisionsAnchorPayload(
  batch: Pick<CivicAnchoredBoardDecisionsBatch, 'vaultRecordHash' | 'batchId'>,
): Readonly<{
  readonly vaultRecordHash: string;
  readonly schemaId: typeof CIVIC_BOARD_DECISIONS_ANCHOR_SCHEMA;
  readonly purpose: string;
}> {
  return Object.freeze({
    vaultRecordHash: batch.vaultRecordHash,
    schemaId: CIVIC_BOARD_DECISIONS_ANCHOR_SCHEMA,
    purpose: civicBoardDecisionsAnchorPurpose(batch.batchId),
  });
}