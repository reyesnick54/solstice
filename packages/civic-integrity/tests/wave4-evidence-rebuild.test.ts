import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import { runCivicEvidencePipeline } from '../src/evidence/pipeline.ts';
import { graphDigestsAtTimes, rebuildCivicEvidenceFromAnchors } from '../src/evidence/rebuild.ts';
import { createInMemorySnapshotStore } from '../src/evidence/snapshot.ts';

describe('Wave 4 civic evidence rebuild (I6)', () => {
  it('replays anchored vault rows to identical graph digests at multiple as-of times', () => {
    const clock = new FrozenClock(asUtcInstant('2026-01-01T00:00:00.000Z'));
    const initial = runCivicEvidencePipeline(clock);
    const times = [
      asUtcInstant('2026-03-01T14:00:00.000Z'),
      asUtcInstant('2026-04-13T10:00:00.000Z'),
      asUtcInstant('2026-04-16T00:00:00.000Z'),
      asUtcInstant('2026-04-21T00:00:00.000Z'),
    ] as const;

    const snapshotOnly = createInMemorySnapshotStore();
    for (const digest of initial.snapshotStore.listDigests()) {
      const bytes = initial.snapshotStore.get(digest)!;
      snapshotOnly.put(digest, bytes);
    }

    const rebuilt = rebuildCivicEvidenceFromAnchors({
      snapshotStore: snapshotOnly,
      anchoredBatches: initial.anchoredBatches,
      vaultRecords: initial.vault.list(),
    });

    const expected = graphDigestsAtTimes(initial.graph, times);
    const actual = graphDigestsAtTimes(rebuilt.graph, times);
    for (const t of times) {
      assert.equal(actual.get(t as string), expected.get(t as string), `digest mismatch at ${t}`);
    }
    assert.equal(rebuilt.batchRoots.get(initial.anchoredBatches[0]!.batchId), initial.anchoredBatches[0]!.batchRoot);
  });
});