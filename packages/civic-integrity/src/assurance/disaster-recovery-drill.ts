import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import { runCivicEvidencePipeline } from '../evidence/pipeline.ts';
import { graphDigestsAtTimes, rebuildCivicEvidenceFromAnchors } from '../evidence/rebuild.ts';
import { createInMemorySnapshotStore } from '../evidence/snapshot.ts';
import { reportBodyDigest } from './canonical-report.ts';

export type SkyreyDisasterRecoveryDrillResult = Readonly<{
  readonly schema: 'sunrey.skyrey.dr_drill.v1';
  readonly status: 'PASS' | 'FAIL';
  readonly replayDigestMatches: boolean;
  readonly digest: string;
}>;

export function runSkyreyDisasterRecoveryDrill(): SkyreyDisasterRecoveryDrillResult {
  const clock = new FrozenClock(asUtcInstant('2026-01-01T00:00:00.000Z'));
  const initial = runCivicEvidencePipeline(clock);
  const times = [
    asUtcInstant('2026-03-01T14:00:00.000Z'),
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
  let matches = true;
  for (const t of times) {
    if (actual.get(t as string) !== expected.get(t as string)) {
      matches = false;
    }
  }

  const body = {
    schema: 'sunrey.skyrey.dr_drill.v1' as const,
    status: matches ? ('PASS' as const) : ('FAIL' as const),
    replayDigestMatches: matches,
  };

  return Object.freeze({
    ...body,
    digest: reportBodyDigest(body),
  });
}