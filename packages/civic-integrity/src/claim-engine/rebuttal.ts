import { civicRecordDigest } from '../codec/hash.ts';
import { digestRebuttalAnchor } from '../codec/records.ts';
import type { CivicRebuttalAnchorRecordV1 } from '../codec/records.ts';

export type CivicRebuttalDraftV1 = Readonly<{
  readonly rebuttalId: string;
  readonly claimId: string;
  readonly subjectKind: CivicRebuttalAnchorRecordV1['subjectKind'];
  readonly subjectId: string;
  readonly bodyUtf8: string;
  readonly filedAtUtc: string;
}>;

export function sealRebuttalAnchor(draft: CivicRebuttalDraftV1): {
  readonly record: CivicRebuttalAnchorRecordV1;
  readonly digest: string;
} {
  const bodyDigest = civicRecordDigest('sunrey/civic/extracted_text/v1', {
    textUtf8: draft.bodyUtf8,
    sourceLabel: 'INSTITUTIONAL_RIGHT_OF_REPLY',
  });
  const record: CivicRebuttalAnchorRecordV1 = Object.freeze({
    schemaVersion: 'cip.rebuttal_anchor.v1',
    rebuttalId: draft.rebuttalId,
    claimId: draft.claimId,
    subjectKind: draft.subjectKind,
    subjectId: draft.subjectId,
    bodyDigest,
    filedAtUtc: draft.filedAtUtc,
  });
  return Object.freeze({ record, digest: digestRebuttalAnchor(record) });
}