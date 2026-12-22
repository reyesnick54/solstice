import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import { runCivicEvidencePipeline } from '../evidence/pipeline.ts';
import { graphDigestsAtTimes, rebuildCivicEvidenceFromAnchors } from '../evidence/rebuild.ts';
import { createInMemorySnapshotStore, snapshotContentDigest } from '../evidence/snapshot.ts';
import { readWave4SyntheticBytes, WAVE4_SYNTHETIC_DOCUMENTS } from '../sources/fixtures.ts';
import { buildFixtureCalibrationRegistry } from './calibration.ts';
import { createAnchoredSnapshotEvidencePort } from './evidence-port.ts';
import { ClaimEngine } from './engine.ts';
import type { ClaimEngineIntakeOutcome } from './engine.ts';

export type Wave5ClaimPipelineResult = Readonly<{
  readonly evidenceSeed: string;
  readonly outcomes: readonly ClaimEngineIntakeOutcome[];
  readonly rebuildMatches: boolean;
  readonly reviewTaskCount: number;
}>;

/** Offline Wave 5 rehearsal on Wave 4 synthetic fixtures (no network, no gate). */
export function runWave5ClaimPipeline(clock = new FrozenClock(asUtcInstant('2026-04-21T00:00:00.000Z'))): Wave5ClaimPipelineResult {
  const evidence = runCivicEvidencePipeline(clock);
  const borealis = WAVE4_SYNTHETIC_DOCUMENTS.find((doc) => doc.key === 'borealis.execution.en.v1')!;
  const coralense = WAVE4_SYNTHETIC_DOCUMENTS.find((doc) => doc.key === 'coralense.stats.en.v1')!;
  const borealisSnapshot = snapshotContentDigest(readWave4SyntheticBytes(borealis.filename));
  const coralenseSnapshot = snapshotContentDigest(readWave4SyntheticBytes(coralense.filename));

  const engine = new ClaimEngine({
    evidence: createAnchoredSnapshotEvidencePort(evidence),
    calibration: buildFixtureCalibrationRegistry(),
  });
  const outcomes: ClaimEngineIntakeOutcome[] = [];
  const at = clock.now();

  outcomes.push(
    engine.processFixtureScenario({
      scenario: 'borealis_budget_execution_fact',
      claimId: 'civic.claim.wave5.fact.001',
      subjectId: borealis.subjectId,
      subjectKind: borealis.subjectKind,
      sourceId: borealis.sourceId,
      snapshotDigest: borealisSnapshot,
      recordedAt: at,
    }),
  );
  outcomes.push(
    engine.processFixtureScenario({
      scenario: 'coralense_stats_view',
      claimId: 'civic.claim.wave5.view.001',
      subjectId: coralense.subjectId,
      subjectKind: coralense.subjectKind,
      sourceId: coralense.sourceId,
      snapshotDigest: coralenseSnapshot,
      recordedAt: at,
    }),
  );
  outcomes.push(
    engine.processFixtureScenario({
      scenario: 'value_stance_only',
      claimId: 'civic.claim.wave5.value.001',
      subjectId: borealis.subjectId,
      subjectKind: borealis.subjectKind,
      sourceId: borealis.sourceId,
      snapshotDigest: borealisSnapshot,
      recordedAt: at,
    }),
  );
  outcomes.push(
    engine.processFixtureScenario({
      scenario: 'uncited',
      claimId: 'civic.claim.wave5.bad.uncited',
      subjectId: borealis.subjectId,
      subjectKind: borealis.subjectKind,
      sourceId: borealis.sourceId,
      snapshotDigest: borealisSnapshot,
      recordedAt: at,
    }),
  );
  outcomes.push(
    engine.processFixtureScenario({
      scenario: 'prompt_injection',
      claimId: 'civic.claim.wave5.bad.injection',
      subjectId: borealis.subjectId,
      subjectKind: borealis.subjectKind,
      sourceId: borealis.sourceId,
      snapshotDigest: borealisSnapshot,
      recordedAt: at,
    }),
  );

  const snapshotOnly = createInMemorySnapshotStore();
  for (const digest of evidence.snapshotStore.listDigests()) {
    const bytes = evidence.snapshotStore.get(digest);
    if (bytes) {
      snapshotOnly.put(digest, bytes);
    }
  }
  const rebuilt = rebuildCivicEvidenceFromAnchors({
    snapshotStore: snapshotOnly,
    anchoredBatches: evidence.anchoredBatches,
    vaultRecords: evidence.vault.list(),
  });
  const digestBefore = evidence.graphDigests.get('2026-04-21T00:00:00.000Z');
  const digestAfter = graphDigestsAtTimes(rebuilt.graph, [asUtcInstant('2026-04-21T00:00:00.000Z')]).get(
    '2026-04-21T00:00:00.000Z',
  );

  return Object.freeze({
    evidenceSeed: evidence.seed,
    outcomes: Object.freeze(outcomes),
    rebuildMatches: digestBefore === digestAfter,
    reviewTaskCount: engine.reviewQueue.list().length,
  });
}