/**
 * Q32 transcendental kernel (512-bit internal series, floor outputs).
 */

import { readFileSync } from 'node:fs';

import { floorDiv, ONE, qmul } from '../../verification/fixed.ts';
import { QEXP_MAX_Q32 } from './q64.ts';

export const LN2_Q32 = BigInt(
  (
    JSON.parse(readFileSync(new URL('./tables.json', import.meta.url), 'utf8')) as {
      ln2Q32: string;
    }
  ).ln2Q32,
);

const FRAC = 512n;
const ONE_F = 1n << FRAC;

function q32ToF(xQ32: bigint): bigint {
  return xQ32 << (FRAC - 32n);
}

function fToQ32(xF: bigint): bigint {
  return floorDiv(xF, 1n << (FRAC - 32n));
}

function mulF(aF: bigint, bF: bigint): bigint {
  return (aF * bF) >> FRAC;
}

function ln1pSeriesF(uF: bigint): bigint {
  let term = uF;
  let sum = 0n;
  for (let k = 1n; k <= 160n; k++) {
    const contrib = term / k;
    sum += k % 2n === 1n ? contrib : -contrib;
    term = mulF(term, uF);
    if (term === 0n) {
      break;
    }
  }
  return sum;
}

function expSeriesF(rF: bigint): bigint {
  let term = ONE_F;
  let sum = ONE_F;
  for (let k = 1n; k <= 120n; k++) {
    term = mulF(term, rF);
    term = term / k;
    sum += term;
    if (term === 0n) {
      break;
    }
  }
  return sum;
}

function normalizeF(xF: bigint): { e: bigint; m: bigint } {
  let m = xF;
  let e = 0n;
  while (m >= 2n * ONE_F) {
    m >>= 1n;
    e += 1n;
  }
  while (m < ONE_F) {
    m <<= 1n;
    e -= 1n;
  }
  return { e, m };
}

/** Natural log in Q32. */
export function qln(xQ32: bigint): bigint {
  if (xQ32 <= 0n) {
    throw new RangeError('qln expects x > 0');
  }
  const xF = q32ToF(xQ32);
  const { e, m } = normalizeF(xF);
  const lnM = ln1pSeriesF(m - ONE_F);
  const ln2F = q32ToF(LN2_Q32);
  return fToQ32(e * ln2F + lnM);
}

/** exp in Q32 with saturated positive range. */
export function qexp(yQ32: bigint): bigint {
  const yF = q32ToF(yQ32);
  const ln2F = q32ToF(LN2_Q32);
  const k = floorDiv(yF, ln2F);
  const rF = yF - k * ln2F;
  const erF = expSeriesF(rF);
  let num = erF * ONE;
  let den = ONE_F;
  if (k >= 0n) {
    num <<= k;
  } else {
    den <<= -k;
  }
  let out = floorDiv(num, den);
  if (out < 0n) {
    return 0n;
  }
  if (out > QEXP_MAX_Q32) {
    return QEXP_MAX_Q32;
  }
  return out;
}

/** Positive-base power in Q32 via exp(b·ln a). */
export function qpow(baseQ32: bigint, expQ32: bigint): bigint {
  if (baseQ32 <= 0n) {
    throw new RangeError('qpow base must be positive');
  }
  if (expQ32 === 0n) {
    return ONE;
  }
  return qexp(qmul(expQ32, qln(baseQ32)));
}