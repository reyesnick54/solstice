import { civicRecordDigest } from '../codec/hash.ts';
import { q } from '../verification/fixed.ts';
import type { ApproveLensVersionDecision } from './board-decisions.ts';

export type LensSpec = {
  readonly lensId: string;
  readonly lensVersion: string;
  readonly methodDigest: string;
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
  kappaMinQ32: q(67n, 100n),
  wMinQ32: q(50n, 100n),
  bootstrapDraws: 128,
  seedStabilityK: 5,
  seedSpreadToleranceQ32: q(15n, 100n),
  sensitivityWeightDecisionIds: Object.freeze(['weights.strict', 'weights.lenient']),
  legalReviewState: 'RESEARCH_REQUIRED',
});

export const WAVE8_FIXTURE_LENS_LENIENT: LensSpec = Object.freeze({
  ...WAVE8_FIXTURE_LENS_STRICT,
  lensVersion: 'wave8-fixture-lenient-1',
  methodDigest: '0000000000000000000000000000000000000000000000000000000000000002',
  kappaMinQ32: q(50n, 100n),
});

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