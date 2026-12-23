/** Q32.32 fixed-point helpers for PoBV paths (Wave 6). */

export const ONE = 1n << 32n;

export function q(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) {
    throw new RangeError('q: division by zero');
  }
  return (numerator * ONE) / denominator;
}

export function qmul(a: bigint, b: bigint): bigint {
  return (a * b) / ONE;
}

/** Floor toward negative infinity for signed dividend (matches prompt). */
export function qdiv(a: bigint, b: bigint): bigint {
  if (b === 0n) {
    throw new RangeError('qdiv: division by zero');
  }
  if (b < 0n) {
    return qdiv(-a, -b);
  }
  const prod = a * ONE;
  if (prod >= 0n) {
    return prod / b;
  }
  const abs = (-prod) / b;
  return -abs - ((-prod) % b === 0n ? 0n : 1n);
}

export function isqrt(n: bigint): bigint {
  if (n < 0n) {
    throw new RangeError('isqrt: negative');
  }
  if (n < 2n) {
    return n;
  }
  let x0 = n;
  let x1 = (x0 + n / x0) >> 1n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + n / x0) >> 1n;
  }
  return x0;
}

export function qsqrt(a: bigint): bigint {
  if (a < 0n) {
    throw new RangeError('qsqrt: negative');
  }
  return isqrt(a * ONE);
}

export function compareQ(a: bigint, b: bigint): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}