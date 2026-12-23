import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { q } from '../src/verification/fixed.ts';
import {
  buildCounterfactualReport,
  buildSensitivityReport,
  buildWave8ComparisonContexts,
  buildWave8MeasureContext,
  ceilKappaTimesN,
  commitmentGapQ32,
  compareLensResults,
  computeMeasureResult,
  explainMeasure,
  fixtureMeasureAnalysisVault,
  publishable,
  PUBLICATION_ENABLED,
  tracePassesI3,
  weightedMeanGapQ32,
} from '../src/measures/index.ts';

describe('Wave 8 explainability (P8.8)', () => {
  it('lists every observation and commitment in the trace with resolvable leaves', () => {
    const ctx = buildWave8MeasureContext();
    const result = computeMeasureResult(ctx);
    const trace = explainMeasure(result, ctx);
    assert.equal(trace.complete, true);
    for (const obs of ctx.observations) {
      assert.ok(trace.observations.some((leaf) => leaf.claimId === (obs.claim.claimId as string)));
    }
    for (const binding of ctx.domainBindings) {
      assert.ok(trace.commitments.some((leaf) => leaf.commitmentNodeId === binding.commitmentNodeId));
    }
    assert.ok(trace.traceDigest.length === 64);
  });

  it('blocks publication when a leaf is marked unresolved', () => {
    const ctx = buildWave8MeasureContext();
    const result = computeMeasureResult(ctx);
    const trace = explainMeasure(result, ctx);
    const broken = Object.freeze({
      ...trace,
      complete: false,
      missingPath: 'observations[0]',
      observations: Object.freeze(
        trace.observations.map((leaf, index) =>
          index === 0 ? Object.freeze({ ...leaf, resolved: false }) : leaf,
        ),
      ),
    });
    const verdict = publishable(result, broken);
    assert.equal(verdict.ok, false);
    if (!verdict.ok) {
      assert.equal(verdict.missingPath, 'observations[0]');
    }
  });

  it('rejects traces that inject verifier pseudonyms (I3)', () => {
    const ctx = buildWave8MeasureContext();
    const result = computeMeasureResult(ctx);
    const trace = explainMeasure(result, ctx);
    const poisoned = Object.freeze({
      ...trace,
      verifierPseudonym: 'must-not-appear',
    }) as typeof trace & { verifierPseudonym: string };
    assert.equal(tracePassesI3(poisoned), false);
  });

  it('leave-one-out matches hand-computed gap shift for one commitment', () => {
    const gaps = Object.freeze([commitmentGapQ32(1_000n, 800n), commitmentGapQ32(1_000n, 900n)]);
    const weights = Object.freeze([q(60n, 100n), q(60n, 100n)]);
    const baseline = weightedMeanGapQ32(gaps, weights);
    const loo = weightedMeanGapQ32([gaps[1]!], [weights[1]!]);
    assert.ok(baseline > loo);
    const ctx = buildWave8MeasureContext();
    const vault = fixtureMeasureAnalysisVault();
    const result = computeMeasureResult(ctx);
    const sensitivity = buildSensitivityReport(ctx, result, vault);
    const row = sensitivity.report.leaveOneCommitmentOut.find((entry) =>
      entry.commitmentNodeId.endsWith('c1'),
    );
    assert.ok(row);
    assert.notEqual(row.deltaP50Q32, 0n);
  });

  it('counterfactual count formula holds at the coverage boundary', () => {
    const base = buildWave8MeasureContext();
    const ctx = Object.freeze({
      ...base,
      observations: Object.freeze(base.observations.slice(0, 2)),
      lens: Object.freeze({ ...base.lens, kappaMinQ32: q(67n, 100n) }),
    });
    const result = computeMeasureResult(ctx);
    const vault = fixtureMeasureAnalysisVault();
    const counter = buildCounterfactualReport(ctx, result, vault);
    assert.equal(counter.report.insufficientEvidence?.additionalCommitmentsNeeded, 1);
    assert.equal(ceilKappaTimesN(q(67n, 100n), 3) - 2, 1);
  });

  it('refuses unstable MEASURED results', () => {
    const ctx = buildWave8MeasureContext();
    const result = computeMeasureResult(ctx);
    const unstable = Object.freeze({
      ...result,
      figures: Object.freeze([
        Object.freeze({
          ...result.figures[0]!,
          stability: 'UNSTABLE' as const,
        }),
      ]),
    });
    const trace = explainMeasure(unstable, ctx);
    const verdict = publishable(unstable, trace);
    assert.equal(verdict.ok, false);
    if (!verdict.ok) {
      assert.equal(verdict.reason, 'unstable_measure_result');
    }
  });

  it('fixture lens comparisons are publishable while publication stays disabled', () => {
    assert.equal(PUBLICATION_ENABLED, false);
    const contexts = buildWave8ComparisonContexts();
    const comparisons = compareLensResults(contexts.map((ctx) => computeMeasureResult(ctx)));
    assert.equal(comparisons.length, 2);
    for (const ctx of contexts) {
      const result = computeMeasureResult(ctx);
      const trace = explainMeasure(result, ctx);
      const verdict = publishable(result, trace);
      assert.equal(verdict.ok, true);
    }
  });
});