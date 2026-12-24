import { civicRecordDigest } from '../codec/hash.ts';
import { q } from '../verification/fixed.ts';
import type { ApproveLensVersionDecision } from './board-decisions.ts';
import type { C2gEstimator } from './c2g.ts';

export type LensSpec = {
  readonly lensId: string;
  readonly lensVersion: string;
  readonly methodDigest: string;
  /**
   * Estimator the lens runs (P8.4). BOOTSTRAP_C2G_V1 resamples per-commitment point gaps;
   * BAYES_C2G_V1 draws each commitment's gap from its posterior and aggregates draw by draw.
   */
  readonly estimator: C2gEstimator;
  /** BAYES_C2G_V1 priors and scale (Q32) and draw count; ignored by BOOTSTRAP_C2G_V1. */
  readonly bayesAlpha0Q32: bigint;
  readonly bayesBeta0Q32: bigint;
  readonly bayesS0Q32: bigint;
  readonly bayesDrawCount: number;
  readonly kappaMinQ32: bigint;
  readonly wMinQ32: bigint;
  readonly bootstrapDraws: number;
  readonly seedStabilityK: number;
  readonly seedSpreadToleranceQ32: bigint;
  readonly sensitivityWeightDecisionIds: readonly string[];
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export const WAVE8_FIXTURE_LENS_STRICT: LensSpec = Object.freeze({
  lensId: 'cip.lens.commitment_conduct_gap.strict.v1',
  lensVersion: 'wave8-fixture-strict-1',
  methodDigest: '0000000000000000000000000000000000000000000000000000000000000001',
  estimator: 'BOOTSTRAP_C2G_V1',
  bayesAlpha0Q32: q(1n, 1n),
  bayesBeta0Q32: q(1n, 1n),
  bayesS0Q32: q(1n, 10n),
  bayesDrawCount: 256,
  kappaMinQ32: q(67n, 100n),
  wMinQ32: q(50n, 100n),
  bootstrapDraws: 128,
  seedStabilityK: 5,
  seedSpreadToleranceQ32: q(15n, 100n),
  sensitivityWeightDecisionIds: Object.freeze(['weights.strict', 'weights.lenient']),
  legalReviewState: 'RESEARCH_REQUIRED',
});

/**
 * Second, independent fixture lens (P8.7): a different estimator (Bayesian posterior draws)
 * run against the lenient evidence-weights decision. Draw count is reduced for tests; a
 * publication lens uses 100,000 draws.
 */
export const WAVE8_FIXTURE_LENS_BAYES: LensSpec = Object.freeze({
  ...WAVE8_FIXTURE_LENS_STRICT,
  lensId: 'cip.lens.commitment_conduct_gap.bayes.v1',
  lensVersion: 'wave8-fixture-bayes-1',
  methodDigest: '0000000000000000000000000000000000000000000000000000000000000002',
  estimator: 'BAYES_C2G_V1',
  kappaMinQ32: q(50n, 100n),
  // The lenient weights decision assigns 0.40 per observation in the fixture.
  wMinQ32: q(40n, 100n),
  seedSpreadToleranceQ32: q(5n, 100n),
});

/** @deprecated Use WAVE8_FIXTURE_LENS_BAYES; kept as an alias for earlier imports. */
export const WAVE8_FIXTURE_LENS_LENIENT: LensSpec = WAVE8_FIXTURE_LENS_BAYES;

export function digestLensSpec(spec: LensSpec): string {
  return civicRecordDigest('sunrey/civic/lens_spec/v1', spec as unknown as Record<string, unknown>);
}

export function lensSpecFromApproval(
  spec: LensSpec,
  approval: ApproveLensVersionDecision,
): LensSpec {
  if (approval.lensId !== spec.lensId || approval.lensVersion !== spec.lensVersion) {
    throw new Error('lens approval does not match spec');
  }
  if (approval.methodDigest !== spec.methodDigest) {
    throw new Error('methodDigest mismatch');
  }
  return spec;
}