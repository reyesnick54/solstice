import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { lintSkyReyCipSource } from '../../../tools/architectural-linter/src/skyrey-constitution.ts';
import { ONE, q, qmul } from '../src/verification/fixed.ts';
import {
  correlatedSurpriseScore,
  detectCoordinationFlags,
  effectiveInfluenceWeights,
} from '../src/verification/collusion.ts';
import { defaultSkyreyPobvParameters } from '../src/verification/params.ts';
import { wave6TrackRecords, WAVE6_EPOCH_ID } from '../src/verification/fixtures/wave6-epoch.ts';
import type { EpochPseudonym } from '../src/verification/types.ts';
import { baseInfluenceWeight } from '../src/verification/track-record.ts';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

describe('Wave 6 collusion caps (P6.7)', () => {
  it('reduces effective influence for flagged verifiers by gamma', () => {
    const params = defaultSkyreyPobvParameters();
    const records = wave6TrackRecords();
    const base = new Map<EpochPseudonym, bigint>();
    for (const record of records) {
      base.set(record.epochPseudonym, baseInfluenceWeight(record));
    }
    const flagged = new Set<EpochPseudonym>([records[0]!.epochPseudonym]);
    const weights = effectiveInfluenceWeights(base, flagged, params);
    const raw = base.get(records[0]!.epochPseudonym)!;
    const capped = weights.get(records[0]!.epochPseudonym)!;
    assert.equal(capped, qmul(raw, ONE - params.gamma));
  });

  it('flags highly correlated surprise pairs deterministically', () => {
    const params = defaultSkyreyPobvParameters();
    const identical = Array.from({ length: 4 }, (_, index) =>
      Object.freeze({
        epochPseudonym: `ver.cor.${index}` as EpochPseudonym,
        surprises: Object.freeze([q(80n, 100n), q(79n, 100n)]),
      }),
    );
    const record = detectCoordinationFlags({
      epochId: WAVE6_EPOCH_ID,
      vectors: identical,
      params,
    });
    assert.ok(record.flaggedPseudonyms.length >= 2);
    const replay = detectCoordinationFlags({ epochId: WAVE6_EPOCH_ID, vectors: identical, params });
    assert.deepEqual(replay, record);
  });

  it('leaves orthogonal surprise histories unflagged', () => {
    const orthogonal = [
      Object.freeze({ epochPseudonym: 'ver.orth.a' as EpochPseudonym, surprises: Object.freeze([1n, 0n, 0n]) }),
      Object.freeze({ epochPseudonym: 'ver.orth.b' as EpochPseudonym, surprises: Object.freeze([0n, 1n, 0n]) }),
      Object.freeze({ epochPseudonym: 'ver.orth.c' as EpochPseudonym, surprises: Object.freeze([0n, 0n, 1n]) }),
    ];
    const record = detectCoordinationFlags({
      epochId: WAVE6_EPOCH_ID,
      vectors: orthogonal,
      params: defaultSkyreyPobvParameters(),
    });
    assert.equal(record.flaggedPseudonyms.length, 0);
  });

  it('correlatedSurpriseScore is symmetric and bounded', () => {
    const a = [1n, 2n, 3n];
    const b = [2n, 4n, 6n];
    const score = correlatedSurpriseScore(a, b);
    assert.equal(score, correlatedSurpriseScore(b, a));
    assert.ok(score <= ONE);
  });
});

describe('CIP I5 gate constructor guard', () => {
  it('rejects issueGateDecision outside src/gate', () => {
    const rel = 'packages/civic-integrity/src/claim-engine/i5-gate-violation-fixture.ts';
    const source = 'export function issueGateDecision() { return {}; }\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find(
      (r) => r.rule === 'cip-i5-gate-decision-constructor',
    );
    assert.ok(hit);
  });
});