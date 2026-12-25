/**
 * Shamir secret sharing over GF(2^8) with reduction polynomial 0x11B (AES field).
 * Shamir (1979); field layout per SLIP-0039 / HashiCorp Vault shamir package.
 */

import { secureRandomBytes } from '../random.ts';

export type ShamirRandomBytes = (length: number) => Uint8Array;

const GF256_MOD = 0x11b;

/** Multiply in GF(2^8); constant-time shift-and-add (no lookup tables). */
export function gf256Mul(a: number, b: number): number {
  let hi = a & 0xff;
  let lo = b & 0xff;
  let result = 0;
  for (let bit = 0; bit < 8; bit += 1) {
    const mask = -(lo & 1);
    result ^= hi & mask;
    const carry = hi & 0x80;
    hi = (hi << 1) & 0xff;
    if (carry !== 0) {
      hi ^= GF256_MOD;
    }
    lo >>= 1;
  }
  return result & 0xff;
}

export function gf256Add(a: number, b: number): number {
  return (a ^ b) & 0xff;
}

/** a^254 in GF(2^8) for multiplicative inverse when a != 0. */
export function gf256Inv(a: number): number {
  const v = a & 0xff;
  if (v === 0) {
    throw new RangeError('gf256 inverse of zero');
  }
  let result = 1;
  let base = v;
  let exp = 254;
  while (exp > 0) {
    if (exp & 1) {
      result = gf256Mul(result, base);
    }
    base = gf256Mul(base, base);
    exp >>= 1;
  }
  return result & 0xff;
}

export type ShamirShare = Readonly<{
  readonly x: number;
  readonly y: Uint8Array;
}>;

function evalPolynomial(coeffs: readonly number[], x: number): number {
  let result = 0;
  let xPow = 1;
  const xVal = x & 0xff;
  for (const c of coeffs) {
    result = gf256Add(result, gf256Mul(c & 0xff, xPow));
    xPow = gf256Mul(xPow, xVal);
  }
  return result & 0xff;
}

function lagrangeAtZero(shares: readonly ShamirShare[], byteIndex: number): number {
  let result = 0;
  for (let j = 0; j < shares.length; j += 1) {
    let numerator = 1;
    let denominator = 1;
    const xj = shares[j]!.x & 0xff;
  const yj = shares[j]!.y[byteIndex]! & 0xff;
    for (let m = 0; m < shares.length; m += 1) {
      if (m === j) continue;
      const xm = shares[m]!.x & 0xff;
      numerator = gf256Mul(numerator, xm);
      denominator = gf256Mul(denominator, gf256Add(xj, xm));
    }
    const term = gf256Mul(yj, gf256Mul(numerator, gf256Inv(denominator)));
    result = gf256Add(result, term);
  }
  return result & 0xff;
}

export function shamirSplit(
  secret: Uint8Array,
  threshold: number,
  shareCount: number,
  rng: ShamirRandomBytes = (n) => secureRandomBytes(n),
): ShamirShare[] {
  if (secret.length === 0) {
    throw new RangeError('secret must be non-empty');
  }
  if (threshold < 2 || shareCount < threshold || shareCount > 255) {
    throw new RangeError('require 2 <= threshold <= shareCount <= 255');
  }
  const coeffsPerByte: number[][] = [];
  for (let i = 0; i < secret.length; i += 1) {
    const coeffs = [secret[i]! & 0xff];
    const random = rng(threshold - 1);
    for (let d = 1; d < threshold; d += 1) {
      coeffs.push(random[d - 1]! & 0xff);
    }
    coeffsPerByte.push(coeffs);
  }
  const shares: ShamirShare[] = [];
  for (let x = 1; x <= shareCount; x += 1) {
    const y = new Uint8Array(secret.length);
    for (let b = 0; b < secret.length; b += 1) {
      y[b] = evalPolynomial(coeffsPerByte[b]!, x);
    }
    shares.push({ x, y });
  }
  return Object.freeze(shares) as ShamirShare[];
}

export function shamirCombine(shares: readonly ShamirShare[]): Uint8Array {
  if (shares.length === 0) {
    throw new RangeError('at least one share required');
  }
  const xs = new Set<number>();
  const length = shares[0]!.y.length;
  for (const share of shares) {
    if (share.x < 1 || share.x > 255) {
      throw new RangeError('share x must be 1..255');
    }
    if (share.y.length !== length) {
      throw new RangeError('share length mismatch');
    }
    if (xs.has(share.x)) {
      throw new RangeError('duplicate share x');
    }
    xs.add(share.x);
  }
  const secret = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) {
    secret[i] = lagrangeAtZero(shares, i);
  }
  return secret;
}