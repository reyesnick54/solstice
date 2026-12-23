import { ONE, floorDiv, q, qdiv, qmul } from '../verification/fixed.ts';

export function clipQ32(x: bigint): bigint {
  if (x < 0n) {
    return 0n;
  }
  if (x > ONE) {
    return ONE;
  }
  return x;
}

/** Commitment–conduct gap in Q32: clip((target − observed) / target, 0, 1). */
export function commitmentGapQ32(targetMinor: bigint, observedMinor: bigint): bigint {
  if (targetMinor <= 0n) {
    return 0n;
  }
  const shortfall = targetMinor > observedMinor ? targetMinor - observedMinor : 0n;
  return clipQ32(qdiv(shortfall, targetMinor));
}

/** Weighted mean of gaps in Q32. */
export function weightedMeanGapQ32(
  gaps: readonly bigint[],
  weights: readonly bigint[],
): bigint {
  if (gaps.length === 0 || gaps.length !== weights.length) {
    throw new RangeError('gaps and weights length mismatch');
  }
  let weighted = 0n;
  let totalW = 0n;
  for (let i = 0; i < gaps.length; i++) {
    const w = weights[i]!;
    if (w <= 0n) {
      continue;
    }
    weighted += qmul(gaps[i]!, w);
    totalW += w;
  }
  if (totalW === 0n) {
    return 0n;
  }
  return qdiv(weighted, totalW);
}

/** ceil(kappa_min · n) for integer n and kappa in Q32. */
export function ceilKappaTimesN(kappaMinQ32: bigint, n: number): number {
  if (n < 0) {
    throw new RangeError('n negative');
  }
  if (n === 0) {
    return 0;
  }
  return Number(floorDiv(kappaMinQ32 * BigInt(n) + ONE - 1n, ONE));
}

export function coverageQ32(sufficient: number, total: number): bigint {
  if (total <= 0) {
    return 0n;
  }
  return q(BigInt(sufficient), BigInt(total));
}