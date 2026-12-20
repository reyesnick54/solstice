import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runWorkIndexedEmission } from '@solstice/sunrey-chain/skyrey/emission';

import { lintSkyReyCipSource } from '../tools/architectural-linter/src/skyrey-constitution.ts';

const REPO_ROOT = new URL('../', import.meta.url).pathname;

describe('CIP invariant I1 — no measure-to-money', () => {
  it('emission ignores decoy civic digests (fixture graph)', () => {
    const settled = Object.freeze({
      epochId: 'epoch-fixture',
      settlementRootDigest: new Uint8Array(32),
      claims: Object.freeze([
        Object.freeze({
          claimId: 'claim-1',
          verifiers: Object.freeze([Object.freeze({ verifierPseudonym: 'ver-1', workMinor: 10n })]),
        }),
      ]),
    });
    const params = Object.freeze({ settled, capMinor: 1000n, phiPpm: 1_000_000n, decoyOutputs: Object.freeze([]) });
    const withDecoy = Object.freeze({
      ...params,
      decoyOutputs: Object.freeze([
        Object.freeze({ outputId: 'd1', digest: 'abc', polarity: 'inverted' as const }),
      ]),
    });
    const a = runWorkIndexedEmission(params);
    const b = runWorkIndexedEmission(withDecoy);
    assert.equal(a.emissionMinor, b.emissionMinor);
    assert.deepEqual(a.shares, b.shares);
  });

  it('linter fixture: measures import on emission path names I1', () => {
    const rel = 'packages/sunrey-chain/src/skyrey/emission/bad-import-fixture.ts';
    const source = "import { CIVIC_MEASURES_MODULE_PLACEHOLDER } from '../../../../civic-integrity/src/measures/index.ts';\nvoid CIVIC_MEASURES_MODULE_PLACEHOLDER;\n";
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((row) => row.rule === 'cip-i1-score-blindness-import');
    assert.ok(hit);
    assert.match(hit!.message, /I1/);
  });
});