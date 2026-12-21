import { createHash } from 'node:crypto';

import { civicDomainDigest } from '../codec/hash.ts';

export type SnapshotStore = {
  put(digest: string, bytes: Buffer): void;
  get(digest: string): Buffer | undefined;
  listDigests(): readonly string[];
};

export function createInMemorySnapshotStore(initial?: ReadonlyMap<string, Buffer>): SnapshotStore {
  const map = new Map<string, Buffer>(initial);
  return Object.freeze({
    put(digest: string, bytes: Buffer) {
      if (map.has(digest)) {
        if (!map.get(digest)!.equals(bytes)) {
          throw new Error(`snapshot digest collision for ${digest}`);
        }
        return;
      }
      map.set(digest, Buffer.from(bytes));
    },
    get(digest: string) {
      return map.get(digest);
    },
    listDigests() {
      return Object.freeze([...map.keys()].sort());
    },
  });
}

export function snapshotContentDigest(bytes: Buffer): string {
  return civicDomainDigest('sunrey/civic/snapshot_content/v1', bytes);
}

export function sha256HexContent(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}