import { FrozenClock } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';
import { EvidenceVault, type EvidenceRecord } from '@solstice/evidence';

import { claimProposalBatchLeafDigest } from '../codec/hash.ts';
import { civicEvidenceBatchRoot, stableLeafOrder } from '../evidence/merkle.ts';
import { runCivicEvidencePipeline } from '../evidence/pipeline.ts';
import type { CivicEvidencePipelineResult } from '../evidence/pipeline.ts';
import { WAVE4_SYNTHETIC_DOCUMENTS } from '../sources/fixtures.ts';
import type { CivicAnchoredClaimProposalBatch } from './batch.ts';
import { CIP_CLAIM_PROPOSAL_BATCH_SCHEMA } from './records.ts';
import type { ClaimEngineBindingVersions } from './bindings.ts';
import { runFixtureModelOnDocument, wave5FixtureReviewAndRebuttal } from './batch-fixture-model.ts';
import type { ClaimEngineOutputRecord } from './records.ts';

export type ClaimEngineReplayResult = Readonly<{
  readonly records: readonly ClaimEngineOutputRecord[];
  readonly batchRoot: string;
  readonly leafDigests: readonly string[];
}>;

export function deriveClaimEngineRecords(input: {
  readonly binding: ClaimEngineBindingVersions;
  readonly recordedAt: UtcInstant;
}): readonly ClaimEngineOutputRecord[] {
  const records: ClaimEngineOutputRecord[] = [];
  for (const doc of WAVE4_SYNTHETIC_DOCUMENTS) {
    if (doc.quarantineExpected) {
      continue;
    }
    records.push(
      runFixtureModelOnDocument({
        doc,
        claimId: `cip.claim.wave5.${doc.key}`,
        recordedAt: input.recordedAt,
        binding: input.binding,
      }),
    );
  }
  const sample = WAVE4_SYNTHETIC_DOCUMENTS.find((doc) => doc.key === 'borealis.budget.en.v1');
  if (sample) {
    records.push(
      ...wave5FixtureReviewAndRebuttal({
        claimId: 'cip.claim.wave5.rebuttal.demo',
        subjectId: sample.subjectId,
        recordedAt: input.recordedAt,
      }),
    );
  }
  return Object.freeze(records);
}

export function computeClaimEngineBatchRoot(
  batchId: string,
  records: readonly ClaimEngineOutputRecord[],
): Readonly<{ readonly batchRoot: string; readonly leafDigests: readonly string[] }> {
  const ordered = stableLeafOrder(records, (record) => record.recordDigest);
  const leafDigests = ordered.map((record, leafIndex) =>
    claimProposalBatchLeafDigest({
      batchId,
      leafIndex: BigInt(leafIndex),
      recordDigest: record.recordDigest,
    }),
  );
  return Object.freeze({
    batchRoot: civicEvidenceBatchRoot(leafDigests),
    leafDigests: Object.freeze(leafDigests),
  });
}

export function replayClaimEngineFromAnchors(input: {
  readonly clock: FrozenClock;
  readonly anchoredBatch: CivicAnchoredClaimProposalBatch;
  readonly binding: ClaimEngineBindingVersions;
  readonly vaultRecords: readonly EvidenceRecord[];
  readonly evidenceSnapshots?: CivicEvidencePipelineResult;
}): ClaimEngineReplayResult {
  const evidence = input.evidenceSnapshots ?? runCivicEvidencePipeline(input.clock);
  void evidence;
  const vaultBatch = input.vaultRecords.find(
    (row) =>
      row.kind === CIP_CLAIM_PROPOSAL_BATCH_SCHEMA &&
      row.recordSha256 === input.anchoredBatch.vaultRecordHash,
  );
  if (!vaultBatch) {
    throw new Error('missing claim proposal batch vault row');
  }
  const recordedAt = input.clock.now() as UtcInstant;
  const records = deriveClaimEngineRecords({
    binding: input.binding,
    recordedAt,
  });
  const { batchRoot, leafDigests } = computeClaimEngineBatchRoot(input.anchoredBatch.batchId, records);
  if (batchRoot !== input.anchoredBatch.batchRoot) {
    throw new Error('claim engine replay batch root mismatch');
  }
  const payload = vaultBatch.payload as { readonly batchRoot: string };
  if (payload.batchRoot !== batchRoot) {
    throw new Error('vault batch root mismatch on replay');
  }
  return Object.freeze({ records, batchRoot, leafDigests });
}