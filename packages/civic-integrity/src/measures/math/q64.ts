/** Q64.64 helpers for internal transcendental evaluation (P8.3). Outputs are always floored to Q32. */

import { floorDiv, ONE } from '../../verification/fixed.ts';

export const ONE64 = 1n << 64n;

export function q32ToQ64(xQ32: bigint): bigint {
  return xQ32 << 32n;
}

/** Floor a Q64 value to Q32. */
export function q64ToQ32(xQ64: bigint): bigint {
  return xQ64 >> 32n;
}

export function qmul64(aQ64: bigint, bQ64: bigint): bigint {
  return (aQ64 * bQ64) >> 64n;
}

export function qdiv64(nQ64: bigint, dQ64: bigint): bigint {
  if (dQ64 === 0n) {
    throw new RangeError('qdiv64 divisor zero');
  }
  return floorDiv(nQ64 * ONE64, dQ64);
}

/** Integer power of two scaling on a Q32 value (value * 2^k). */
export function scaleQ32ByPow2(valueQ32: bigint, k: bigint): bigint {
  if (k >= 0n) {
    return valueQ32 << k;
  }
  return valueQ32 >> (-k);
}

export function absQ32(x: bigint): bigint {
  return x < 0n ? -x : x;
}

/** Max positive Q32 we emit from qexp at saturation. */
export const QEXP_MAX_Q32 = 36_893_488_147_419_144_629n;

export { ONE };