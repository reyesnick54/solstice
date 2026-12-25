/**
 * Shamir secret sharing (Shamir 1979) over GF(2^8) with the AES polynomial (0x11B).
 * Each byte of the secret is shared independently (SLIP-0039 / Vault style).
 */

import { securityErr, securityOk, type SecurityResult } from '../errors.ts';
import type { RandomBytesPort } from '../random.ts';
import { secureRandomBytes } from '../random.ts';
import { gf256Add, gf256Div, gf256Mul } from './gf256.ts';

export type ShamirShare = Readonly<{
  readonly x: number;
  readonly y: Uint8Array;
}>;

export type ShamirSplitResult = Readonly<{
  readonly threshold: number;
  readonly shares: readonly ShamirShare[];
}>;

function evalPolynomial(coefficients: readonly number[], x: number): number {
  let acc = 0;
  for (let degree = coefficients.length - 1; degree >= 0; degree -= 1) {
    acc = gf256Add(gf256Mul(acc, x), coefficients[degree]!);
  }
  return acc & 0xff;
}

function lagrangeAtZero(shares: readonly { readonly x: number; readonly y: number }[]): number {
  let secret = 0;
  for (let i = 0; i < shares.length; i += 1) {
    let numerator = 1;
    let denominator = 1;
    const xi = shares[i]!.x;
    for (let j = 0; j < shares.length; j += 1) {
      if (i === j) {
        continue;
      }
      const xj = shares[j]!.x;
      numerator = gf256Mul(numerator, xj);
      denominator = gf256Mul(denominator, gf256Add(xi, xj));
    }
    const coeff = gf256Div(numerator, denominator);
    secret = gf256Add(secret, gf256Mul(coeff, shares[i]!.y));
  }
  return secret & 0xff;
}

export function shamirSplitSecret(input: {
  readonly secret: Uint8Array;
  readonly threshold: number;
  readonly shareIndexes: readonly number[];
  readonly randomBytes?: RandomBytesPort;
}): SecurityResult<ShamirSplitResult> {
  const { secret, threshold, shareIndexes } = input;
  if (threshold < 1 || threshold > 255) {
    return securityErr('POLICY_REJECTED', 'threshold must be in 1..255');
  }
  if (shareIndexes.length < threshold) {
    return securityErr('POLICY_REJECTED', 'need at least threshold share indexes');
  }
  for (const x of shareIndexes) {
    if (x < 1 || x > 255) {
      return securityErr('POLICY_REJECTED', 'share x must be in 1..255');
    }
  }
  const random = input.randomBytes ?? { randomBytes: (n) => secureRandomBytes(n) };
  const shares: ShamirShare[] = [];
  for (const x of shareIndexes) {
    shares.push({ x, y: new Uint8Array(secret.length) });
  }
  for (let byteIdx = 0; byteIdx < secret.length; byteIdx += 1) {
    const coeffs = new Array<number>(threshold);
    coeffs[0] = secret[byteIdx]! & 0xff;
    for (let d = 1; d < threshold; d += 1) {
      coeffs[d] = random.randomBytes(1)[0]! & 0xff;
    }
    for (const share of shares) {
      share.y[byteIdx] = evalPolynomial(coeffs, share.x);
    }
  }
  return securityOk(
    Object.freeze({
      threshold,
      shares: Object.freeze(shares.map((s) => Object.freeze({ x: s.x, y: s.y }))),
    }),
  );
}

export function shamirCombineShares(input: {
  readonly shares: readonly ShamirShare[];
  readonly threshold: number;
}): SecurityResult<Uint8Array> {
  const picked = input.shares.slice(0, input.threshold);
  if (picked.length < input.threshold) {
    return securityErr('POLICY_REJECTED', 'insufficient shares for threshold');
  }
  const xs = new Set<number>();
  for (const s of picked) {
    if (xs.has(s.x)) {
      return securityErr('POLICY_REJECTED', 'duplicate share x');
    }
    xs.add(s.x);
  }
  const length = picked[0]!.y.length;
  for (const s of picked) {
    if (s.y.length !== length) {
      return securityErr('POLICY_REJECTED', 'inconsistent share length');
    }
  }
  const secret = new Uint8Array(length);
  for (let byteIdx = 0; byteIdx < length; byteIdx += 1) {
    const points = picked.map((s) => ({ x: s.x, y: s.y[byteIdx]! }));
    secret[byteIdx] = lagrangeAtZero(points);
  }
  return securityOk(secret);
}

/** Random degree-(threshold-1) polynomial with constant term `constantByte` (proactive refresh). */
export function shamirRandomPolynomialWithConstant(input: {
  readonly constantByte: number;
  readonly threshold: number;
  readonly randomBytes?: RandomBytesPort;
}): number[] {
  const { threshold } = input;
  const random = input.randomBytes ?? { randomBytes: (n) => secureRandomBytes(n) };
  const coeffs = new Array<number>(threshold);
  coeffs[0] = input.constantByte & 0xff;
  for (let d = 1; d < threshold; d += 1) {
    coeffs[d] = random.randomBytes(1)[0]! & 0xff;
  }
  return coeffs;
}

export function shamirEvalPolynomialAt(coefficients: readonly number[], x: number): number {
  return evalPolynomial(coefficients, x);
}

export function shamirLagrangeCoefficientAtZero(
  participatingXs: readonly number[],
  xi: number,
): number {
  let numerator = 1;
  let denominator = 1;
  for (const xj of participatingXs) {
    if (xj === xi) {
      continue;
    }
    numerator = gf256Mul(numerator, xj);
    denominator = gf256Mul(denominator, gf256Add(xi, xj));
  }
  return gf256Div(numerator, denominator);
}