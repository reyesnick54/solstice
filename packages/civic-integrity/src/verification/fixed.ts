/** Q32.32 fixed-point helpers for PoBV (floor toward −∞ on division). */

export const ONE = 1n << 32n;

export function q(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) {
    throw new RangeError('q: denominator must be non-zero');
  }
  if (numerator >= 0n) {
    return (numerator * ONE) / denominator;
  }
  return -(((-numerator) * ONE) / denominator);
}

export function qmul(a: bigint, b: bigint): bigint {
  return (a * b) / ONE;
}

export function qdiv(a: bigint, b: bigint): bigint {
  if (b === 0n) {
    throw new RangeError('qdiv: divisor must be non-zero');
  }
  if (a >= 0n) {
    return (a * ONE) / b;
  }
  return -(((-a) * ONE) / b);
}

export function qadd(a: bigint, b: bigint): bigint {
  return a + b;
}

export function qsub(a: bigint, b: bigint): bigint {
  return a - b;
}

export function qclamp01(value: bigint): bigint {
  if (value < 0n) {
    return 0n;
  }
  if (value > ONE) {
    return ONE;
  }
  return value;
}

export function isqrt(value: bigint): bigint {
  if (value < 0n) {
    throw new RangeError('isqrt: negative');
  }
  if (value < 2n) {
    return value;
  }
  let x0 = value;
  let x1 = (x0 + value / x0) >> 1n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + value / x0) >> 1n;
  }
  return x0;
}

export function qsqrt(a: bigint): bigint {
  if (a < 0n) {
    throw new RangeError('qsqrt: negative');
  }
  return isqrt(a * ONE);
}

export function compareCodeUnit(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}