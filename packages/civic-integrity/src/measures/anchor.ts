import { EvidenceVault } from '@solstice/evidence';

import { civicEvidenceAnchorPurpose } from '../evidence/anchor.ts';
import { civicEvidenceBatchRoot, stableLeafOrder } from '../evidence/merkle.ts';
import type { MeasureResult } from './types.ts';

export const CIVIC_MEASURE_RESULTS_ANCHOR_SCHEMA = 'sunrey.civic_integrity.measure_results.v1' as const;

export type AnchoredMeasureResultBatch = Readonly<{
  readonly schema: typeof CIVIC_MEASURE_RESULTS_ANCHOR_SCHEMA;
  readonly batchId: string;
  readonly merkleRoot: string;
  readonly vaultRecordHash: string;
  readonly results: readonly MeasureResult[];
}>;

export function anchorMeasureResults(input: Readonly<{
  batchId: string;
  results: readonly MeasureResult[];
  vault: EvidenceVault;
  anchorAuthorityKeyId: string;
}>): AnchoredMeasureResultBatch {
  const leaves = stableLeafOrder(
    input.results.map((r) => r.resultDigest),
    (digest) => digest,
  );
  const merkleRoot = civicEvidenceBatchRoot(leaves);
  const payload = Object.freeze({
    schema: CIVIC_MEASURE_RESULTS_ANCHOR_SCHEMA,
    batchId: input.batchId,
    merkleRoot,
    resultDigests: leaves,
    anchorAuthorityKeyId: input.anchorAuthorityKeyId,
  });
  const sealed = input.vault.seal(CIVIC_MEASURE_RESULTS_ANCHOR_SCHEMA, payload);
  return Object.freeze({
    schema: CIVIC_MEASURE_RESULTS_ANCHOR_SCHEMA,
    batchId: input.batchId,
    merkleRoot,
    vaultRecordHash: sealed.recordSha256,
    results: Object.freeze([...input.results]),
  });
}

export function evidenceAnchorMetadata(batch: AnchoredMeasureResultBatch): Readonly<{
  readonly vault_record_hash: string;
  readonly schema_id: string;
  readonly purpose: string;
}> {
  return Object.freeze({
    vault_record_hash: batch.vaultRecordHash,
    schema_id: CIVIC_MEASURE_RESULTS_ANCHOR_SCHEMA,
    purpose: civicEvidenceAnchorPurpose(batch.batchId),
  });
}
