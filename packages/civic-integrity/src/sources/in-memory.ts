import type { CivicSnapshotLookupPort } from './ports.ts';
import type { CivicEvidenceSnapshotRecord } from './types.ts';

export function createInMemoryCivicSnapshotLookup(
  snapshots: readonly CivicEvidenceSnapshotRecord[],
): CivicSnapshotLookupPort {
  const map = new Map<string, CivicEvidenceSnapshotRecord>();
  for (const snap of snapshots) {
    map.set(snap.snapshotId, Object.freeze({ ...snap, content: snap.content }));
  }
  return Object.freeze({
    getSnapshot(snapshotId: string) {
      return map.get(snapshotId);
    },
  });
}