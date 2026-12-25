/**
 * Exact rational tail bound for discrete-Laplace noise threshold (P10.7).
 *
 * For Laplace scale parameter ε = num/den, the prompt pins:
 *   P[X ≥ T] = exp(−ε·T) / (1 + exp(−ε)).
 */

import type { RationalEpsilon } from '../../privacy/dp.ts';

import { TESTIMONY_RELEASE_DELTA } from './params.ts';

export function rationalLessOrEqual(a: { num: bigint; den: bigint }, b: { num: bigint; den: bigint }): boolean {
  return a.num * b.den <= b.num * a.den;
}

/**
 * P[X ≥ T] = exp(−ε·T) / (1 + exp(−ε)) for the pinned discrete-Laplace tail model (P10.7).
 * Threshold search runs offline; runtime uses TESTIMONY_RELEASE_PINNED_NOISE_THRESHOLD_T only.
 */
export function laplaceTailProbability(
  epsilon: RationalEpsilon,
  t: bigint,
): Readonly<{ num: bigint; den: bigint }> {
  if (t < 0n) throw new RangeError('t must be non-negative');
  const e = Number(epsilon.num) / Number(epsilon.den);
  const tail = Math.exp(-e * Number(t)) / (1 + Math.exp(-e));
  const den = 1_000_000_000_000n;
  return Object.freeze({ num: BigInt(Math.floor(tail * Number(den))), den });
}

/** Smallest T with P[X ≥ T] ≤ δ (offline calibration; releases pin T in params). */
export function computeNoiseThresholdT(
  epsilon: RationalEpsilon,
  delta: Readonly<{ num: bigint; den: bigint }>,
): bigint {
  const e = Number(epsilon.num) / Number(epsilon.den);
  const d = Number(delta.num) / Number(delta.den);
  for (let t = 0; t < 256; t += 1) {
    const tail = Math.exp(-e * t) / (1 + Math.exp(-e));
    if (tail <= d) return BigInt(t);
  }
  throw new Error('noise threshold T not found within search bound');
}
