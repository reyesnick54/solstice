/**
 * Chance-corrected collusion edges (PoBV v2). Q32.32 throughout.
 */

import type { BridgingModel, BridgingRating } from './bridging.ts';
import { predictBridging } from './bridging.ts';
import { compareCodeUnits, ONE, qdiv, qmul, qsqrt, sideQ32 } from './fixed.ts';

export type ChanceCollusionParams = Readonly<{
  readonly minShared: number;
  readonly surpriseEps: bigint;
  readonly minCoSurprise: number;
  readonly zQ32: bigint;
}>;

function ratingsOnClaim(ratings: readonly BridgingRating[], claimId: string, exclude: ReadonlySet<string>): BridgingRating[] {
  return ratings.filter((r) => r.claimId === claimId && !exclude.has(r.voter));
}

function shareHiLo(
  rows: readonly BridgingRating[],
  model: BridgingModel,
  mode: 'agreement' | 'surprise',
  surpriseEps: bigint,
): Readonly<{ hi: bigint; lo: bigint }> {
  if (rows.length === 0) {
    return { hi: 0n, lo: 0n };
  }
  let hiN = 0n;
  let loN = 0n;
  const n = BigInt(rows.length);
  for (const r of rows) {
    if (mode === 'agreement') {
      if (r.r >= ONE / 2n) hiN += 1n;
      else loN += 1n;
    } else {
      const pred = predictBridging(model, r.voter, r.claimId);
      const res = r.r - pred;
      if (res >= surpriseEps) hiN += 1n;
      else if (res <= -surpriseEps) loN += 1n;
    }
  }
  return { hi: qdiv(hiN, n), lo: qdiv(loN, n) };
}

function chanceCorrectedJoin(
  sharedClaims: readonly string[],
  observations: number,
  model: BridgingModel,
  exclude: ReadonlySet<string>,
  mode: 'agreement' | 'surprise',
  params: ChanceCollusionParams,
  allRatings: readonly BridgingRating[],
  requireMinCo: boolean,
): boolean {
  let e = 0n;
  let v = 0n;
  for (const c of sharedClaims) {
    const others = ratingsOnClaim(allRatings, c, exclude);
    const { hi, lo } = shareHiLo(others, model, mode, params.surpriseEps);
    const pc = qmul(hi, hi) + qmul(lo, lo);
    e += pc;
    v += qmul(pc, ONE - pc);
  }
  const thresh = e + qmul(params.zQ32, qsqrt(v));
  if (requireMinCo && observations < params.minCoSurprise) {
    return false;
  }
  return BigInt(observations) * ONE > thresh;
}

/** Pair union test for v2: agreement and co-surprise use per-claim null models. */
export function shouldUnionPairV2(input: Readonly<{
  readonly vi: string;
  readonly vj: string;
  readonly sharedClaims: readonly string[];
  readonly model: BridgingModel;
  readonly byVoter: ReadonlyMap<string, ReadonlyMap<string, bigint>>;
  readonly ratings: readonly BridgingRating[];
  readonly params: ChanceCollusionParams;
}>): boolean {
  const { vi, vj, sharedClaims, model, byVoter, ratings, params } = input;
  if (sharedClaims.length < params.minShared) {
    return false;
  }
  const mi = byVoter.get(vi)!;
  const mj = byVoter.get(vj)!;
  let agree = 0;
  let co = 0;
  for (const c of sharedClaims) {
    const ri = mi.get(c)!;
    const rj = mj.get(c)!;
    if (ri === rj) agree += 1;
    const predI = predictBridging(model, vi, c);
    const predJ = predictBridging(model, vj, c);
    const resI = ri - predI;
    const resJ = rj - predJ;
    const bothHi = resI >= params.surpriseEps && resJ >= params.surpriseEps;
    const bothLo = resI <= -params.surpriseEps && resJ <= -params.surpriseEps;
    if (bothHi || bothLo) co += 1;
  }
  const exclude = new Set([vi, vj]);
  if (chanceCorrectedJoin(sharedClaims, agree, model, exclude, 'agreement', params, ratings, false)) {
    return true;
  }
  return chanceCorrectedJoin(sharedClaims, co, model, exclude, 'surprise', params, ratings, true);
}

export function sortVoters(voters: readonly string[]): string[] {
  return [...voters].sort(compareCodeUnits);
}