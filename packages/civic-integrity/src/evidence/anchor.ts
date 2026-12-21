/** EvidenceAnchor payloads — hashes only on chain (ADR-0053 L5). */

export const CIVIC_EVIDENCE_ANCHOR_SCHEMA = 'sunrey.civic_integrity.evidence_batch.v1' as const;

export type CivicAnchoredEvidenceBatch = Readonly<{
  readonly batchId: string;
  readonly batchRoot: string;
  readonly vaultRecordHash: string;
  readonly purpose: string;
  readonly schemaId: typeof CIVIC_EVIDENCE_ANCHOR_SCHEMA;
  readonly anchoredAtUtc: string;
}>;

export function civicEvidenceAnchorPurpose(batchId: string): string {
  return `cip.evidence.batch.anchor:${batchId}`;
}