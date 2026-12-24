import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ONE, q } from '../src/verification/fixed.ts';
import {
  aggregateDomainDraws,
  bootstrapPointEstimateQ32,
  c2gSeed,
  computeCommitmentGap,
  pointGapQ32,
  type C2gCommitmentInput,
  type C2gParameters,
} from '../src/measures/c2g.ts';
import {
  buildWave8ComparisonContexts,
  compareLensResults,
  computeMeasureResult,
} from '../src/measures/index.ts';

// TEST_ONLY draw counts: publication lenses use 100,000 Bayesian draws (P8.6 refuses TEST_ONLY sets).
const TEST_PARAMS = (estimator: C2gParameters['estimator']): C2gParameters =>
  Object.freeze({
    estimator,
    wMinQ32: q(1n, 2n),
    bayes: Object.freeze({ alpha0Q32: ONE, beta0Q32: ONE, s0Q32: q(1n, 10n), drawCount: 2_000 }),
    bootstrap: Object.freeze({ bootstrapB: 2_000 }),
  });

const SEED_INPUT = Object.freeze({
  subjectNodeId: 'ceg.subject.test',
  domainId: 'public_finance',
  commitmentNodeId: 'ceg.commit.test',
  lensVersionDigest: 'lens-digest',
  asOf: '2026-04-16T00:00:00.000Z',
  graphSnapshotDigest: 'a'.repeat(64),
});

function occurrence(n: number, s: 0 | 1, weight = ONE): C2gCommitmentInput {
  return Object.freeze({
    commitmentNodeId: 'ceg.commit.test',
    direction: 'FLOOR',
    kind: 'OCCURRENCE',
    tau: 1n,
    due: true,
    observations: Object.freeze(Array.from({ length: n }, () => Object.freeze({ weightQ32: weight, s }))),
  });
}

function quantity(values: readonly bigint[], tau: bigint, direction: 'FLOOR' | 'CEILING', weight = ONE): C2gCommitmentInput {
  return Object.freeze({
    commitmentNodeId: 'ceg.commit.test',
    direction,
    kind: 'QUANTITY',
    tau,
    due: true,
    observations: Object.freeze(values.map((valueMinor) => Object.freeze({ weightQ32: weight, valueMinor }))),
  });
}

function width(r: { readonly p05Q32: bigint | null; readonly p95Q32: bigint | null }): bigint {
  return (r.p95Q32 ?? 0n) - (r.p05Q32 ?? 0n);
}

describe('Wave 8 per-commitment C2G estimators (P8.4)', () => {
  const seed = c2gSeed(SEED_INPUT);

  for (const estimator of ['BAYES_C2G_V1', 'BOOTSTRAP_C2G_V1'] as const) {
    it(`${estimator}: identical inputs give an identical result; asOf or snapshot change the draws`, () => {
      const input = quantity([700n, 800n, 900n], 1_000n, 'FLOOR');
      const a = computeCommitmentGap(input, TEST_PARAMS(estimator), seed);
      const b = computeCommitmentGap(input, TEST_PARAMS(estimator), seed);
      assert.deepEqual(a, b);
      const otherAsOf = c2gSeed({ ...SEED_INPUT, asOf: '2026-04-17T00:00:00.000Z' });
      const otherSnap = c2gSeed({ ...SEED_INPUT, graphSnapshotDigest: 'b'.repeat(64) });
      assert.notEqual(otherAsOf, seed);
      assert.notEqual(otherSnap, seed);
      assert.notEqual(computeCommitmentGap(input, TEST_PARAMS(estimator), otherAsOf).result.drawsDigest, a.result.drawsDigest);
    });

    it(`${estimator}: 0 ≤ p5 ≤ p50 ≤ p95 ≤ ONE`, () => {
      const r = computeCommitmentGap(quantity([300n, 500n, 650n], 1_000n, 'FLOOR'), TEST_PARAMS(estimator), seed).result;
      assert.equal(r.state, 'MEASURED');
      assert.ok(r.p05Q32! >= 0n && r.p05Q32! <= r.p50Q32! && r.p50Q32! <= r.p95Q32! && r.p95Q32! <= ONE);
    });

    it(`${estimator}: W below W_min gives INSUFFICIENT_EVIDENCE and no figures`, () => {
      const r = computeCommitmentGap(quantity([900n], 1_000n, 'FLOOR', q(1n, 10n)), TEST_PARAMS(estimator), seed).result;
      assert.equal(r.state, 'INSUFFICIENT_EVIDENCE');
      assert.equal(r.p05Q32, null);
      assert.equal(r.p50Q32, null);
      assert.equal(r.p95Q32, null);
      assert.equal(r.drawsDigest, null);
    });

    it(`${estimator}: NOT_DUE is never measured`, () => {
      const r = computeCommitmentGap({ ...quantity([900n], 1_000n, 'FLOOR'), due: false }, TEST_PARAMS(estimator), seed).result;
      assert.equal(r.state, 'NOT_DUE');
      assert.equal(r.p50Q32, null);
    });
  }

  it('BAYES occurrence: fulfilled evidence concentrates the gap near 0, unfulfilled near 1', () => {
    // With a Beta(1, 1) prior, 10 unit-weight observations give g ~ Beta(1, 11): q95 = 1 − 0.05^(1/11) ≈ 0.238.
    const met10 = computeCommitmentGap(occurrence(10, 1), TEST_PARAMS('BAYES_C2G_V1'), seed).result;
    const missed10 = computeCommitmentGap(occurrence(10, 0), TEST_PARAMS('BAYES_C2G_V1'), seed).result;
    assert.ok(met10.p95Q32! < q(1n, 4n), `p95=${met10.p95Q32}`);
    assert.ok(missed10.p05Q32! > q(3n, 4n), `p5=${missed10.p05Q32}`);
    // 40 observations: q95 = 1 − 0.05^(1/41) ≈ 0.070.
    const met40 = computeCommitmentGap(occurrence(40, 1), TEST_PARAMS('BAYES_C2G_V1'), seed).result;
    const missed40 = computeCommitmentGap(occurrence(40, 0), TEST_PARAMS('BAYES_C2G_V1'), seed).result;
    assert.ok(met40.p95Q32! < q(1n, 10n), `p95=${met40.p95Q32}`);
    assert.ok(missed40.p05Q32! > q(9n, 10n), `p5=${missed40.p05Q32}`);
  });

  it('BAYES: adding corroborated observations with the same values narrows the interval (20 seeds)', () => {
    for (let i = 0; i < 20; i++) {
      const s = c2gSeed({ ...SEED_INPUT, commitmentNodeId: `ceg.commit.seed.${i}` });
      const few = computeCommitmentGap(quantity([800n, 800n], 1_000n, 'FLOOR'), TEST_PARAMS('BAYES_C2G_V1'), s).result;
      const many = computeCommitmentGap(
        quantity(Array.from({ length: 16 }, () => 800n), 1_000n, 'FLOOR'),
        TEST_PARAMS('BAYES_C2G_V1'),
        s,
      ).result;
      assert.ok(width(many) < width(few), `seed ${i}: ${width(many)} !< ${width(few)}`);
    }
  });

  it('HELD (zero-weight) observations do not change any output', () => {
    const base = quantity([700n, 800n], 1_000n, 'FLOOR');
    const withHeld: C2gCommitmentInput = Object.freeze({
      ...base,
      observations: Object.freeze([...base.observations, Object.freeze({ weightQ32: 0n, valueMinor: 1n })]),
    });
    for (const estimator of ['BAYES_C2G_V1', 'BOOTSTRAP_C2G_V1'] as const) {
      assert.deepEqual(
        computeCommitmentGap(withHeld, TEST_PARAMS(estimator), seed).result,
        computeCommitmentGap(base, TEST_PARAMS(estimator), seed).result,
      );
    }
  });

  it('CEILING inversion on a hand-checked case', () => {
    // limit 1,000; spent 1,250 → f = 1000/1250 = 0.8 → g = 0.2
    assert.equal(pointGapQ32('CEILING', 1_000n, 1_250n), ONE - q(4n, 5n));
    // spent under the limit → fully met
    assert.equal(pointGapQ32('CEILING', 1_000n, 900n), 0n);
    assert.equal(bootstrapPointEstimateQ32(quantity([1_250n], 1_000n, 'CEILING')), ONE - q(4n, 5n));
  });

  it('hand-computed bootstrap point estimate (A9)', () => {
    // weights 1, 1, 0.5; values 400, 600, 500; tau 1000 → Σw·x / (Σw·τ) = 1250 / 2500 = 0.5
    const input: C2gCommitmentInput = Object.freeze({
      commitmentNodeId: 'ceg.commit.test',
      direction: 'FLOOR',
      kind: 'QUANTITY',
      tau: 1_000n,
      due: true,
      observations: Object.freeze([
        Object.freeze({ weightQ32: ONE, valueMinor: 400n }),
        Object.freeze({ weightQ32: ONE, valueMinor: 600n }),
        Object.freeze({ weightQ32: q(1n, 2n), valueMinor: 500n }),
      ]),
    });
    assert.equal(bootstrapPointEstimateQ32(input), ONE - q(1n, 2n));
  });

  it('tau = 0 is refused', () => {
    assert.throws(() => computeCommitmentGap(quantity([1n], 0n, 'FLOOR'), TEST_PARAMS('BAYES_C2G_V1'), seed), /tau/);
  });

  it('domain draws aggregate draw by draw and refuse mismatched draw counts', () => {
    assert.deepEqual(
      aggregateDomainDraws([
        { draws: [0n, ONE], omegaQ32: ONE },
        { draws: [ONE, ONE], omegaQ32: ONE },
      ]),
      [ONE / 2n, ONE],
    );
    assert.throws(() =>
      aggregateDomainDraws([
        { draws: [0n], omegaQ32: ONE },
        { draws: [0n, 0n], omegaQ32: ONE },
      ]),
    );
  });

  it('the two fixture lenses run different estimators and differ in method and weights (independent)', () => {
    const [strict, bayes] = buildWave8ComparisonContexts();
    assert.equal(strict!.lens.estimator, 'BOOTSTRAP_C2G_V1');
    assert.equal(bayes!.lens.estimator, 'BAYES_C2G_V1');
    assert.notEqual(strict!.weightsDecision.weightsDecisionId, bayes!.weightsDecision.weightsDecisionId);
    const results = [computeMeasureResult(strict!), computeMeasureResult(bayes!)];
    for (const r of results) {
      const f = r.figures[0]!;
      assert.equal(f.kind, 'MEASURED');
    }
    assert.notDeepEqual(results[0]!.figures[0]!.interval, results[1]!.figures[0]!.interval);
    assert.equal(compareLensResults(results).length, 2);
    // Deterministic replay of the Bayesian lens.
    assert.equal(computeMeasureResult(bayes!).resultDigest, results[1]!.resultDigest);
  });
});
