/**
 * Deterministic fixed-point samplers for civic measure lenses (P8.3).
 */

import { DetRng, ONE, q, qdiv, qmul, qsqrt } from '../../verification/fixed.ts';
import { qexp, qln } from './kernel.ts';
import { uOpen } from './uopen.ts';

export const MAX_REJECTION_ITERATIONS = 1024;

const ONE_THIRD_Q32 = q(1n, 3n);
const GAMMA_ACCEPT_SLOPE_Q32 = q(331n, 10_000n);
const LN_EPS_Q32 = qdiv(1n, 1_000_000_000_000n);

function qadd(a: bigint, b: bigint): bigint {
  return a + b;
}

function uniformOpen11(rng: DetRng): bigint {
  // (-1, 1) open via affine map of uOpen
  return qmul(2n * ONE, uOpen(rng)) - ONE;
}

/** Marsaglia polar standard normal (mean 0, scale 1), Q32. */
export function sampleStandardNormalQ32(rng: DetRng): bigint {
  for (let i = 0; i < MAX_REJECTION_ITERATIONS; i++) {
    const u1 = uniformOpen11(rng);
    const u2 = uniformOpen11(rng);
    const s = qadd(qmul(u1, u1), qmul(u2, u2));
    if (s >= ONE || s <= 0n) {
      continue;
    }
    const factor = qsqrt(qdiv(qmul(-2n * ONE, qln(s)), s));
    return qmul(u1, factor);
  }
  throw new RangeError('sampleStandardNormalQ32 rejection budget exceeded');
}

/** Shape ≥ 1 Gamma(shape, 1) Marsaglia–Tsang, shape in Q32. */
export function sampleGammaGteOneQ32(rng: DetRng, shapeQ32: bigint): bigint {
  if (shapeQ32 < ONE) {
    throw new RangeError('sampleGammaGteOneQ32 expects shape >= 1');
  }
  const d = shapeQ32 - ONE_THIRD_Q32;
  const nineD = qmul(9n * ONE, d);
  const c = qdiv(ONE, qsqrt(nineD));
  for (let i = 0; i < MAX_REJECTION_ITERATIONS; i++) {
    let x = 0n;
    let v = 0n;
    do {
      x = sampleStandardNormalQ32(rng);
      v = ONE + qmul(c, x);
    } while (v <= 0n);
    v = qmul(qmul(v, v), v);
    const u = uOpen(rng);
    const x3 = qmul(qmul(x, x), x);
    const quick = ONE - qmul(GAMMA_ACCEPT_SLOPE_Q32, x3);
    if (u < quick) {
      return qmul(d, v);
    }
    const lhs = qln(u);
    const x2 = qmul(x, x);
    const rhs = qdiv(x2, 2n * ONE) + qadd(d, qadd(-v, qmul(d, qln(v))));
    if (lhs < rhs) {
      return qmul(d, v);
    }
  }
  throw new RangeError('sampleGammaGteOneQ32 rejection budget exceeded');
}

/** Gamma(shape, 1) for shape > 0, shape in Q32. */
export function sampleGammaQ32(rng: DetRng, shapeQ32: bigint): bigint {
  if (shapeQ32 <= 0n) {
    throw new RangeError('sampleGammaQ32 expects positive shape');
  }
  if (shapeQ32 < ONE) {
    const boosted = sampleGammaQ32(rng, shapeQ32 + ONE);
    const u = uOpen(rng);
    return qmul(boosted, qpowSmall(shapeQ32, u));
  }
  return sampleGammaGteOneQ32(rng, shapeQ32);
}

/** u^(1/shape) for shape in (0,1], via exp((ln u)/shape). */
function qpowSmall(shapeQ32: bigint, uQ32: bigint): bigint {
  const lnU = qln(uQ32);
  const invShape = qdiv(ONE, shapeQ32);
  return qexp(qmul(invShape, lnU));
}

/** Beta(alpha, beta) on (0,1) in Q32; parameters are positive Q32 scalars. */
export function sampleBetaQ32(rng: DetRng, alphaQ32: bigint, betaQ32: bigint): bigint {
  if (alphaQ32 <= 0n || betaQ32 <= 0n) {
    throw new RangeError('sampleBetaQ32 expects positive alpha and beta');
  }
  const x = sampleGammaQ32(rng, alphaQ32);
  const y = sampleGammaQ32(rng, betaQ32);
  const denom = qadd(x, y);
  if (denom <= LN_EPS_Q32) {
    return uOpen(rng);
  }
  return qdiv(x, denom);
}

export function sampleNormalQ32(rng: DetRng, meanQ32: bigint, sdQ32: bigint): bigint {
  if (sdQ32 <= 0n) {
    throw new RangeError('sampleNormalQ32 expects positive sd');
  }
  return qadd(meanQ32, qmul(sdQ32, sampleStandardNormalQ32(rng)));
}

/** Stress helper for benchmarks/tests. */
export function betaDrawStream(
  rng: DetRng,
  alphaQ32: bigint,
  betaQ32: bigint,
  count: number,
): bigint[] {
  const out: bigint[] = [];
  for (let i = 0; i < count; i++) {
    out.push(sampleBetaQ32(rng, alphaQ32, betaQ32));
  }
  return out;
}

export function isOpenUnitQ32(x: bigint): boolean {
  return x > 0n && x < ONE;
}

export function isPositiveQ32(x: bigint): boolean {
  return x > 0n;
}