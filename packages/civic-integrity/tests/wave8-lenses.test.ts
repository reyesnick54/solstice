import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { q } from '../src/verification/fixed.ts';
import {
  buildWave8ComparisonContexts,
  buildWave8MeasureContext,
  ceilKappaTimesN,
  commitmentGapQ32,
  compareLensResults,
  computeMeasureResult,
  publishable,
  PUBLICATION_ENABLED,
} from '../src/measures/index.ts';
// PUBLICATION_ENABLED from board layer (P8.1)

describe('Wave 8 lenses and C2G measures (P8.7)', () => {
  it('computes domain-level gap intervals on the Wave 8 fixture', () => {
    const ctx = buildWave8MeasureContext();
    const result = computeMeasureResult(ctx);
    assert.equal(result.lensId, ctx.lens.lensId);
    assert.equal(result.figures.length, 1);
    const figure = result.figures[0]!;
    assert.equal(figure.kind, 'MEASURED');
    assert.equal(figure.policyDomainId, 'public_finance');
    assert.ok(figure.interval);
    assert.ok(figure.interval.p05Q32 <= figure.interval.p50Q32);
    assert.ok(figure.interval.p50Q32 <= figure.interval.p95Q32);
    assert.equal(figure.stability, 'STABLE');
    assert.equal(commitmentGapQ32(1_000n, 800n), q(1n, 5n));
  });

  it('reports insufficient evidence below kappa coverage', () => {
    const base = buildWave8MeasureContext();
    const ctx = Object.freeze({
      ...base,
      observations: Object.freeze(base.observations.slice(0, 2)),
      lens: Object.freeze({
        ...base.lens,
        kappaMinQ32: q(67n, 100n),
      }),
    });
    const result = computeMeasureResult(ctx);
    const figure = result.figures[0]!;
    assert.equal(figure.kind, 'INSUFFICIENT_EVIDENCE');
    assert.equal(figure.interval, null);
    assert.equal(ceilKappaTimesN(q(67n, 100n), 3), 3);
    assert.equal(ceilKappaTimesN(q(67n, 100n), 3) - 2, 1);
  });

  it('plural lenses compare without cross-subject ordering (I4)', () => {
    const contexts = buildWave8ComparisonContexts();
    const results = contexts.map((ctx) => computeMeasureResult(ctx));
    const comparisons = compareLensResults(results);
    assert.equal(comparisons.length, 2);
    assert.notEqual(comparisons[0]!.resultDigest, comparisons[1]!.resultDigest);
    const serialized = JSON.stringify(comparisons);
    assert.equal(/rank/i.test(serialized), false);
    assert.equal(/"score"/i.test(serialized), false);
  });

  it('publishable awaits trace while publication remains disabled', () => {
    assert.equal(PUBLICATION_ENABLED, false);
    const result = computeMeasureResult(buildWave8MeasureContext());
    const verdict = publishable(result);
    assert.equal(verdict.ok, false);
    if (!verdict.ok) {
      assert.equal(verdict.reason, 'missing_measure_trace');
    }
  });
});