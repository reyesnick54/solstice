import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildMetamorphicEmitPayload,
  consensusEmissionFingerprint,
  sampleMetamorphicAnchorPayload,
} from '@solstice/sunrey-chain/skyrey/emission';

import { lintSkyReyCipSource } from '../tools/architectural-linter/src/skyrey-constitution.ts';

const REPO_ROOT = new URL('../', import.meta.url).pathname;

describe('CIP invariant I1 — no measure-to-money', () => {
  it('consensus wire builders ignore decoy civic digests', () => {
    const anchor = sampleMetamorphicAnchorPayload();
    const emit = buildMetamorphicEmitPayload(anchor);
    const baseline = Object.freeze({ anchor, emit, decoyOutputs: Object.freeze([]) });
    const withDecoy = Object.freeze({
      anchor,
      emit,
      decoyOutputs: Object.freeze([
        Object.freeze({ outputId: 'd1', digest: 'abc', polarity: 'inverted' as const }),
      ]),
    });
    assert.equal(consensusEmissionFingerprint(baseline), consensusEmissionFingerprint(withDecoy));
  });

  it('linter fixture: reward path rejects package import of measures', () => {
    const rel = 'packages/civic-integrity/src/reward/bad-import.ts';
    const source =
      "import { compareCodeUnits } from '@solstice/civic-integrity/measures';\nvoid compareCodeUnits;\n";
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((row) => row.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });

  it('linter fixture: measures import on emission path names I1', () => {
    const rel = 'packages/sunrey-chain/src/skyrey/emission/bad-import-fixture.ts';
    const source = "import { CIVIC_MEASURES_MODULE_PLACEHOLDER } from '../../../../civic-integrity/src/measures/index.ts';\nvoid CIVIC_MEASURES_MODULE_PLACEHOLDER;\n";
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((row) => row.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });
});