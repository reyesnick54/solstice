import { createHash } from 'node:crypto';

import type { CivicSnapshotLookupPort } from '../../sources/ports.ts';
import type { CegCommitmentByteSpanRef } from '../nodes.ts';

export type CommitmentByteSpanIssueCode =
  | 'SNAPSHOT_NOT_FOUND'
  | 'SNAPSHOT_QUARANTINED'
  | 'SNAPSHOT_NOT_ANCHORED'
  | 'BYTE_SPAN_OUT_OF_RANGE'
  | 'BYTE_SPAN_MISMATCH';

export type CommitmentByteSpanIssue = Readonly<{
  readonly code: CommitmentByteSpanIssueCode;
  readonly path: string;
  readonly detail: string;
}>;

export function civicSnapshotSliceSha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function validateCommitmentByteSpans(
  spans: readonly CegCommitmentByteSpanRef[],
  snapshotLookup: CivicSnapshotLookupPort,
): readonly CommitmentByteSpanIssue[] {
  const issues: CommitmentByteSpanIssue[] = [];
  for (const [index, span] of spans.entries()) {
    const path = `byteSpanRefs[${index}]`;
    if (span.offset < 0n || span.length <= 0n) {
      issues.push({
        code: 'BYTE_SPAN_OUT_OF_RANGE',
        path,
        detail: 'offset must be non-negative and length must be positive',
      });
      continue;
    }
    const snapshot = snapshotLookup.getSnapshot(span.snapshotId);
    if (!snapshot) {
      issues.push({ code: 'SNAPSHOT_NOT_FOUND', path, detail: `unknown snapshot ${span.snapshotId}` });
      continue;
    }
    if (snapshot.quarantined) {
      issues.push({
        code: 'SNAPSHOT_QUARANTINED',
        path,
        detail: snapshot.quarantineReasonCode ?? 'snapshot quarantined',
      });
      continue;
    }
    if (!snapshot.anchored) {
      issues.push({ code: 'SNAPSHOT_NOT_ANCHORED', path, detail: 'snapshot is not anchored on chain' });
      continue;
    }
    const content = snapshot.content;
    const offset = span.offset;
    const end = offset + span.length;
    if (end > BigInt(content.length)) {
      issues.push({
        code: 'BYTE_SPAN_OUT_OF_RANGE',
        path,
        detail: `span end ${end.toString()} exceeds snapshot length ${content.length}`,
      });
      continue;
    }
    const start = Number(offset);
    const len = Number(span.length);
    const slice = content.subarray(start, start + len);
    const digest = civicSnapshotSliceSha256(slice);
    if (digest !== span.contentSha256) {
      issues.push({ code: 'BYTE_SPAN_MISMATCH', path, detail: 'cited bytes do not match contentSha256' });
    }
  }
  return Object.freeze(issues);
}

export function extractSnapshotSlice(
  snapshotLookup: CivicSnapshotLookupPort,
  span: CegCommitmentByteSpanRef,
): Uint8Array | null {
  const snapshot = snapshotLookup.getSnapshot(span.snapshotId);
  if (!snapshot || snapshot.quarantined || !snapshot.anchored) {
    return null;
  }
  const start = Number(span.offset);
  const len = Number(span.length);
  if (start < 0 || len <= 0 || start + len > snapshot.content.length) {
    return null;
  }
  return snapshot.content.subarray(start, start + len);
}