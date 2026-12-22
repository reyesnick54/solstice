/**
 * Span-entailment evidence port over the Wave 4 evidence layer.
 *
 * A snapshot counts as anchored only when its evidence leaf re-derives from
 * (batch id, leaf index, evidence digest) and the Merkle inclusion proof
 * verifies against the batch root that was anchored through EvidenceAnchor.
 * Snapshot bytes must hash to the cited content digest.
 */

import { evidenceBatchLeafDigest } from '../codec/hash.ts';
import type { CivicAnchoredEvidenceBatch } from '../evidence/anchor.ts';
import { verifyCivicEvidenceBatchInclusion } from '../evidence/merkle.ts';
import type { CivicAnchoredSnapshotInclusion } from '../evidence/pipeline.ts';
import { snapshotContentDigest, type SnapshotStore } from '../evidence/snapshot.ts';
import type { CipSpanEvidencePort } from './span-entailment.ts';

export type AnchoredSnapshotEvidenceSource = Readonly<{
  readonly snapshotStore: SnapshotStore;
  readonly anchoredBatches: readonly CivicAnchoredEvidenceBatch[];
  readonly anchoredSnapshotInclusions: readonly CivicAnchoredSnapshotInclusion[];
  readonly anchoredBatchLeaves: ReadonlyMap<string, readonly string[]>;
  readonly quarantinedSnapshotDigests: ReadonlySet<string>;
}>;

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function createAnchoredSnapshotEvidencePort(source: AnchoredSnapshotEvidenceSource): CipSpanEvidencePort {
  const anchored = new Map<string, boolean>();
  const verify = (snapshotDigest: string): boolean => {
    for (const inclusion of source.anchoredSnapshotInclusions) {
      if (inclusion.snapshotDigest !== snapshotDigest) {
        continue;
      }
      const batch = source.anchoredBatches.find((row) => row.batchId === inclusion.batchId);
      const leaves = source.anchoredBatchLeaves.get(inclusion.batchId);
      if (!batch || !leaves) {
        continue;
      }
      const leaf = evidenceBatchLeafDigest({
        batchId: inclusion.batchId,
        leafIndex: BigInt(inclusion.leafIndex),
        evidenceDigest: inclusion.evidenceDigest,
      });
      if (leaf !== inclusion.proof.leafDigest) {
        continue;
      }
      const sorted = [...leaves].sort(compareCodeUnits);
      if (verifyCivicEvidenceBatchInclusion(batch.batchRoot, inclusion.proof, sorted)) {
        return true;
      }
    }
    return false;
  };
  return Object.freeze({
    snapshotBytes(snapshotDigest: string): Uint8Array | undefined {
      const bytes = source.snapshotStore.get(snapshotDigest);
      if (!bytes || snapshotContentDigest(bytes) !== snapshotDigest) {
        return undefined;
      }
      return new Uint8Array(bytes);
    },
    isQuarantined(snapshotDigest: string): boolean {
      return source.quarantinedSnapshotDigests.has(snapshotDigest);
    },
    isAnchored(snapshotDigest: string): boolean {
      if (source.quarantinedSnapshotDigests.has(snapshotDigest)) {
        return false;
      }
      if (!anchored.has(snapshotDigest)) {
        anchored.set(snapshotDigest, verify(snapshotDigest));
      }
      return anchored.get(snapshotDigest)!;
    },
  });
}

/** Port with no anchored evidence: every citation fails closed. */
export const NO_ANCHORED_EVIDENCE: CipSpanEvidencePort = Object.freeze({
  snapshotBytes: () => undefined,
  isQuarantined: () => false,
  isAnchored: () => false,
});
