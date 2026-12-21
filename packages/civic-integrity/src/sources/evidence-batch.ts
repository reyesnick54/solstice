import { evidenceBatchLeafDigest } from '../codec/hash.ts';
import { digestTranslationRecord, type CipTranslationRecordV1 } from './translation.ts';

export function translationRecordEvidenceDigest(record: CipTranslationRecordV1): string {
  return digestTranslationRecord(record);
}

export function evidenceBatchLeafForTranslationRecord(input: {
  readonly batchId: string;
  readonly leafIndex: bigint;
  readonly record: CipTranslationRecordV1;
}): Readonly<{ readonly evidenceDigest: string; readonly leafDigest: string }> {
  const evidenceDigest = translationRecordEvidenceDigest(input.record);
  const leafDigest = evidenceBatchLeafDigest({
    batchId: input.batchId,
    leafIndex: input.leafIndex,
    evidenceDigest,
  });
  return Object.freeze({ evidenceDigest, leafDigest });
}