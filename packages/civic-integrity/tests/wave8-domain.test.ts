import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { EvidenceVault } from '@solstice/evidence';
import { q } from '../src/verification/fixed.ts';

import { lintSkyReyCipSource } from '../../../tools/architectural-linter/src/skyrey-constitution.ts';
import {
  anchorMeasureResults,
  buildWave8MeasureContext,
  computeMeasureResult,
  insufficientFiguresHaveNoInterval,
  measureDomain,
  measureResultCanonicalBodyForTest,
  measureResultCanonicalJson,
  replayMeasure,
  WAVE8_FIXTURE_LENS_LENIENT,
} from '../src/measures/index.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('Wave 8 P8.5 domain gap measures', () => {
  it('coverage boundaries: sufficient observations publish and partial coverage does not', () => {
    const publishCtx = buildWave8MeasureContext('publish');
    const figure = measureDomain(publishCtx, 'public_finance', 'institution:alpina-finance');
    assert.equal(figure.kind, 'MEASURED');
    assert.ok(figure.interval);

    const base = buildWave8MeasureContext('insufficient');
    const insufficientCtx = Object.freeze({
      ...base,
      observations: Object.freeze(base.observations.slice(0, 2)),
      lens: Object.freeze({ ...base.lens, kappaMinQ32: q(67n, 100n) }),
    });
    const blockedFigure = measureDomain(insufficientCtx, 'public_finance', 'institution:alpina-finance');
    assert.equal(blockedFigure.kind, 'INSUFFICIENT_EVIDENCE');
  });

  it('INSUFFICIENT_EVIDENCE carries no interval in object or canonical encoding', () => {
    const base = buildWave8MeasureContext('insufficient-encoding');
    const ctx = Object.freeze({
      ...base,
      observations: Object.freeze(base.observations.slice(0, 2)),
      lens: Object.freeze({ ...base.lens, kappaMinQ32: q(67n, 100n) }),
    });
    const result = computeMeasureResult(ctx);
    assert.ok(insufficientFiguresHaveNoInterval(result));
    const canonical = measureResultCanonicalBodyForTest(result);
    assert.ok(canonical.includes('"interval":null'));
    assert.equal(canonical.includes('p50Q32'), false);
  });

  it('lenient lens differs from strict on the same fixture seed family', () => {
    const strict = measureResultCanonicalJson(computeMeasureResult(buildWave8MeasureContext('baseline-a')));
    const lenientCtx = Object.freeze({
      ...buildWave8MeasureContext('baseline-b'),
      lens: WAVE8_FIXTURE_LENS_LENIENT,
    });
    const lenient = measureResultCanonicalJson(computeMeasureResult(lenientCtx));
    assert.notEqual(strict, lenient);
  });

  it('replay reproduces resultDigest', () => {
    const ctx = buildWave8MeasureContext('replay');
    const result = computeMeasureResult(ctx);
    const vault = new EvidenceVault(new FrozenClock(ctx.asOf));
    const batch = anchorMeasureResults({
      batchId: 'wave8-domain-fixture-batch',
      results: [result],
      vault,
      anchorAuthorityKeyId: 'skyrey.civic.evidence.anchor.authority.testnet',
    });
    replayMeasure({ anchored: batch, context: ctx });
  });

  it('as-of context is stable when observations are trimmed for another run', () => {
    const ctx = buildWave8MeasureContext('as-of-stable');
    const before = computeMeasureResult(ctx).resultDigest;
    const trimmed = Object.freeze({ ...ctx, observations: Object.freeze(ctx.observations.slice(0, 2)) });
    assert.notEqual(computeMeasureResult(trimmed).resultDigest, before);
    assert.equal(computeMeasureResult(ctx).resultDigest, before);
  });

  it('linter rejects forbidden rank field under src/measures', () => {
    const rel = 'packages/civic-integrity/src/measures/example-bad-rank-field.ts';
    const source = readFileSync(
      join(REPO_ROOT, 'packages/civic-integrity/src/measures/fixtures/lint-i4-forbidden-rank.ts'),
      'utf8',
    );
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find(
      (r) => r.rule === 'cip-i4-measure-forbidden-field',
    );
    assert.ok(hit);
    assert.match(hit!.message, /I4/);
  });
});
