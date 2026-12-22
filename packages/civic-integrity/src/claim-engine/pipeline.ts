import { FrozenClock } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';

import { runCivicEvidencePipeline, type CivicEvidencePipelineResult } from '../evidence/pipeline.ts';
import { WAVE4_SYNTHETIC_DOCUMENTS } from '../sources/fixtures.ts';
import { batchClaimEngineOutputs, type CivicAnchoredClaimProposalBatch } from './batch.ts';
import type { ClaimEngineBindingVersions } from './bindings.ts';
import { WAVE5_FIXTURE_BINDING_VERSIONS } from './bindings.ts';
import { runFixtureModelOnDocument, wave5FixtureReviewAndRebuttal } from './fixture-model.ts';
import type { ClaimEngineOutputRecord } from './records.ts';
import { replayClaimEngineFromAnchors } from './replay.ts';

export const WAVE5_CLAIM_ENGINE_BATCH_SEED = 'civic.claim_engine.batch.wave5-fixture-seed-v1' as const;

export type ClaimEnginePipelineResult = Readonly<{
  readonly seed: string;
  readonly binding: ClaimEngineBindingVersions;
  readonly records: readonly ClaimEngineOutputRecord[];
  readonly vault: EvidenceVault;
  readonly anchoredBatch: CivicAnchoredClaimProposalBatch;
  readonly evidence: CivicEvidencePipelineResult;
}>;

export function runClaimEngineFixturePipeline(
  clock: FrozenClock,
  evidence?: CivicEvidencePipelineResult,
): ClaimEnginePipelineResult {
  const evidenceResult = evidence ?? runCivicEvidencePipeline(clock);
  const recordedAt = clock.now() as UtcInstant;
  const binding = WAVE5_FIXTURE_BINDING_VERSIONS;
  const vault = new EvidenceVault(clock);
  const records: ClaimEngineOutputRecord[] = [];

  for (const doc of WAVE4_SYNTHETIC_DOCUMENTS) {
    if (doc.quarantineExpected) {
      continue;
    }
    const claimId = `cip.claim.wave5.${doc.key}`;
    records.push(
      runFixtureModelOnDocument({
        doc,
        claimId,
        recordedAt,
        binding,
      }),
    );
  }

  const sample = WAVE4_SYNTHETIC_DOCUMENTS.find((doc) => doc.key === 'borealis.budget.en.v1');
  if (sample) {
    records.push(
      ...wave5FixtureReviewAndRebuttal({
        claimId: 'cip.claim.wave5.rebuttal.demo',
        subjectId: sample.subjectId,
        recordedAt,
      }),
    );
  }

  const { anchored } = batchClaimEngineOutputs({
    batchId: WAVE5_CLAIM_ENGINE_BATCH_SEED,
    records,
    vault,
  });

  return Object.freeze({
    seed: WAVE5_CLAIM_ENGINE_BATCH_SEED,
    binding,
    records: Object.freeze(records),
    vault,
    anchoredBatch: anchored,
    evidence: evidenceResult,
  });
}

export { replayClaimEngineFromAnchors };