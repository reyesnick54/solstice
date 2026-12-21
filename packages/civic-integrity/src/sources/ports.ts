import type { CivicEvidenceSnapshotRecord } from './types.ts';

export type CivicSnapshotLookupPort = Readonly<{
  getSnapshot(snapshotId: string): CivicEvidenceSnapshotRecord | undefined;
}>;