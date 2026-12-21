import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import { cegGraphDigestAsKnown } from '../src/evidence/digest.ts';
import { runCivicEvidencePipeline } from '../src/evidence/pipeline.ts';

describe('Wave 4 civic evidence determinism', () => {
  it('identical seed and fixtures yield identical batch roots and graph digests', () => {
    const clockA = new FrozenClock(asUtcInstant('2026-01-01T00:00:00.000Z'));
    const clockB = new FrozenClock(asUtcInstant('2026-01-01T00:00:00.000Z'));
    const left = runCivicEvidencePipeline(clockA);
    const right = runCivicEvidencePipeline(clockB);

    assert.equal(left.seed, right.seed);
    assert.deepEqual(
      left.anchoredBatches.map((b) => b.batchRoot),
      right.anchoredBatches.map((b) => b.batchRoot),
    );
    assert.deepEqual(
      left.anchoredBatches.map((b) => b.vaultRecordHash),
      right.anchoredBatches.map((b) => b.vaultRecordHash),
    );

    const t = asUtcInstant('2026-04-16T00:00:00.000Z');
    assert.equal(
      cegGraphDigestAsKnown(left.graph, t),
      cegGraphDigestAsKnown(right.graph, t),
    );

    for (const [sourceId, head] of left.versionHeads.entries()) {
      assert.equal(right.versionHeads.get(sourceId), head);
    }
  });
});