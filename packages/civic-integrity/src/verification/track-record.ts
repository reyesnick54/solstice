import { ONE, q, qdiv, qmul, isqrt } from './fixed.ts';
import type { SkyreyPobvParameters } from './params.ts';
import type { EpochPseudonym, RevealedBallotV1, VerifierTrackRecordV1 } from './types.ts';

/** Wilson score lower bound in Q32.32 (p_hat on successes/total). */
export function wilsonLowerBoundQ32(success: bigint, total: bigint, z: bigint): bigint {
  if (total <= 0n) {
    return 0n;
  }
  const p = q(success, total);
  const z2 = qmul(z, z);
  const denom = ONE + qdiv(z2, total);
  const center = p + qdiv(z2, 2n * total);
  const variance = qdiv(qmul(p, ONE - p), total);
  const marginTerm = qdiv(z2, 4n * total * total);
  const spread = qmul(z, qsqrtBounded(variance + marginTerm));
  const lower = qdiv(center - spread, denom);
  return lower < 0n ? 0n : lower > ONE ? ONE : lower;
}

function qsqrtBounded(a: bigint): bigint {
  if (a < 0n) {
    return 0n;
  }
  let x0 = a;
  if (x0 === 0n) {
    return 0n;
  }
  let x1 = (x0 + a / x0) >> 1n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + a / x0) >> 1n;
  }
  return x0;
}

export function baseInfluenceWeight(record: VerifierTrackRecordV1): bigint {
  if (record.totalCount <= 0n) {
    return ONE / 4n;
  }
  const ratio = q(record.correctCount, record.totalCount);
  return ratio === 0n ? ONE / 8n : ratio;
}

export function trustedCoreMembership(
  record: VerifierTrackRecordV1,
  params: SkyreyPobvParameters,
): boolean {
  if (record.totalCount <= 0n) {
    return false;
  }
  return q(record.correctCount, record.totalCount) >= params.trustedCoreThreshold;
}

export function trustedCorePseudonyms(
  records: readonly VerifierTrackRecordV1[],
  params: SkyreyPobvParameters,
): ReadonlySet<EpochPseudonym> {
  const core = new Set<EpochPseudonym>();
  for (const record of records) {
    if (trustedCoreMembership(record, params)) {
      core.add(record.epochPseudonym);
    }
  }
  return core;
}

export function ballotsForClaim(
  claimId: string,
  ballots: readonly RevealedBallotV1[],
): readonly RevealedBallotV1[] {
  return ballots;
}

export type TrackRecordUpdateV1 = Readonly<{
  readonly epochPseudonym: EpochPseudonym;
  readonly correctDelta: bigint;
  readonly totalDelta: bigint;
  readonly brierDeltaQ32: bigint;
}>;