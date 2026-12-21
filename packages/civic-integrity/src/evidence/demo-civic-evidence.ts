#!/usr/bin/env node
import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import { cegGraphDigestAsKnown } from './digest.ts';
import { runCivicEvidencePipeline } from './pipeline.ts';
import { graphDigestsAtTimes, rebuildCivicEvidenceFromAnchors } from './rebuild.ts';
import { createInMemorySnapshotStore } from './snapshot.ts';

const clock = new FrozenClock(asUtcInstant('2026-01-01T00:00:00.000Z'));
const initial = runCivicEvidencePipeline(clock);

const before = cegGraphDigestAsKnown(initial.graph, asUtcInstant('2026-04-13T10:00:00.000Z'));
const after = cegGraphDigestAsKnown(initial.graph, asUtcInstant('2026-04-21T00:00:00.000Z'));

console.log('Wave 4 civic evidence demo (synthetic fixtures only)');
console.log('admitted_sources', initial.graph.nodes.nodes.size, 'ceg_nodes');
console.log('anchored_batches', initial.anchoredBatches.map((b) => b.batchId).join(', '));
console.log('graph_digest_2026-04-13', before);
console.log('graph_digest_2026-04-21', after);

const snapshotOnly = createInMemorySnapshotStore();
for (const digest of initial.snapshotStore.listDigests()) {
  const bytes = initial.snapshotStore.get(digest);
  if (bytes) {
    snapshotOnly.put(digest, bytes);
  }
}

const rebuilt = rebuildCivicEvidenceFromAnchors({
  snapshotStore: snapshotOnly,
  anchoredBatches: initial.anchoredBatches,
  vaultRecords: initial.vault.list(),
});
const rebuiltDigests = graphDigestsAtTimes(rebuilt.graph, [
  asUtcInstant('2026-04-13T10:00:00.000Z'),
  asUtcInstant('2026-04-21T00:00:00.000Z'),
]);
console.log('rebuild_digest_2026-04-13', rebuiltDigests.get('2026-04-13T10:00:00.000Z'));
console.log('rebuild_matches', rebuiltDigests.get('2026-04-13T10:00:00.000Z') === before);