import { ONE, qdiv, qmul, qsqrt } from './fixed.ts';

/** Wilson score lower bound with z² = 4 (z = 2) in Q32.32. */
export function wilsonLowerBoundQ32(successes: bigint, total: bigint): bigint {
  if (total <= 0n) {
    return 0n;
  }
  const z2 = 4n * ONE;
  const n = total;
  const p = qdiv(successes, n);
  const num =
    p +
    qdiv(z2, 2n * n) -
    qmul(2n * ONE, qsqrt(qdiv(qmul(p, ONE - p), n) + qdiv(z2, 4n * n * n)));
  const den = ONE + qdiv(z2, n);
  return qdiv(num, den);
}