/**
 * Shamir secret sharing over GF(2^8) with reduction polynomial x^8+x^4+x^3+x+1 (0x11B).
 * Shamir (1979); field layout as SLIP-0039 and HashiCorp Vault shamir.
 */

import type { SecurityResult } from './errors.ts';
import { securityErr, securityOk } from './errors.ts';

const GF_PRIMITIVE_POLY = 0x11b;

export function gf256Add(a: number, b: number): number {
  return (a ^ b) & 0xff;
}

export function gf256Mul(a: number, b: number): number {
  let aa = a & 0xff;
  let bb = b & 0xff;
  let product = 0;
  for (let bit = 0; bit < 8; bit += 1) {
    if (bb & 1) {
      product ^= aa;
    }
    const high = aa & 0x80;
    aa = (aa << 1) & 0xff;
    if (high !== 0) {
      aa ^= GF_PRIMITIVE_POLY & 0xff;
    }
    bb >>= 1;
  }
  return product;
}

function gf256Pow(base: number, exponent: number): number {
  let result = 1;
  let b = base & 0xff;
  let e = exponent;
  while (e > 0) {
    if (e & 1) {
      result = gf256Mul(result, b);
    }
    b = gf256Mul(b, b);
    e >>= 1;
  }
  return result;
}

export function gf256Inv(a: number): SecurityResult<number> {
  const value = a & 0xff;
  if (value === 0) {
    return securityErr('INVALID_INPUT', 'GF256 inverse of zero');
  }
  return securityOk(gf256Pow(value, 254));
}

export function gf256Div(a: number, b: number): SecurityResult<number> {
  if (b === 0) {
    return securityErr('INVALID_INPUT', 'GF256 division by zero');
  }
  if (a === 0) {
    return securityOk(0);
  }
  const inv = gf256Inv(b);
  if (!inv.ok) {
    return inv;
  }
  return securityOk(gf256Mul(a, inv.value));
}

export type ShamirShareV1 = Readonly<{
  readonly schemaVersion: 'security.shamir.share.v1';
  readonly shareIndex: number;
  readonly shareBytes: Uint8Array;
}>;

export type ShamirSplitInput = Readonly<{
  readonly threshold: number;
  readonly shareCount: number;
  readonly secret: Uint8Array;
  readonly randomCoefficient: (byteLength: number) => Uint8Array;
}>;

function assertThreshold(threshold: number, shareCount: number): SecurityResult<void> {
  if (!Number.isInteger(threshold) || threshold < 2 || threshold > 255) {
    return securityErr('INVALID_INPUT', 'threshold must be an integer in [2, 255]');
  }
  if (!Number.isInteger(shareCount) || shareCount < threshold || shareCount > 255) {
    return securityErr('INVALID_INPUT', 'shareCount must be an integer in [threshold, 255]');
  }
  return securityOk(undefined);
}

function evalPolynomial(coefficients: readonly number[], x: number): number {
  let result = 0;
  for (let power = coefficients.length - 1; power >= 0; power -= 1) {
    result = gf256Add(gf256Mul(result, x), coefficients[power]!);
  }
  return result;
}

/** Split `secret` into `shareCount` shares requiring `threshold` to reconstruct. Share indices are 1..shareCount. */
export function shamirSplitGf256(input: ShamirSplitInput): SecurityResult<readonly ShamirShareV1[]> {
  const checked = assertThreshold(input.threshold, input.shareCount);
  if (!checked.ok) {
    return checked;
  }
  if (input.secret.length === 0) {
    return securityErr('INVALID_INPUT', 'secret must be non-empty');
  }

  const shares: ShamirShareV1[] = [];
  const payloads: Uint8Array[] = [];
  for (let shareIndex = 1; shareIndex <= input.shareCount; shareIndex += 1) {
    payloads.push(new Uint8Array(input.secret.length));
  }

  for (let byteIndex = 0; byteIndex < input.secret.length; byteIndex += 1) {
    const coeffs = new Array<number>(input.threshold);
    coeffs[0] = input.secret[byteIndex]!;
    if (input.threshold > 1) {
      const random = input.randomCoefficient(input.threshold - 1);
      for (let k = 1; k < input.threshold; k += 1) {
        coeffs[k] = random[k - 1]!;
      }
    }
    for (let shareIndex = 1; shareIndex <= input.shareCount; shareIndex += 1) {
      payloads[shareIndex - 1]![byteIndex] = evalPolynomial(coeffs, shareIndex);
    }
  }

  for (let shareIndex = 1; shareIndex <= input.shareCount; shareIndex += 1) {
    shares.push(
      Object.freeze({
        schemaVersion: 'security.shamir.share.v1',
        shareIndex,
        shareBytes: payloads[shareIndex - 1]!,
      }),
    );
  }
  return securityOk(Object.freeze(shares));
}

function lagrangeAtZero(shares: readonly ShamirShareV1[], byteIndex: number): SecurityResult<number> {
  let result = 0;
  for (let i = 0; i < shares.length; i += 1) {
    const xi = shares[i]!.shareIndex;
    let numerator = 1;
    let denominator = 1;
    for (let j = 0; j < shares.length; j += 1) {
      if (i === j) {
        continue;
      }
      const xj = shares[j]!.shareIndex;
      numerator = gf256Mul(numerator, xj);
      denominator = gf256Mul(denominator, gf256Add(xj, xi));
    }
    const scale = gf256Div(numerator, denominator);
    if (!scale.ok) {
      return scale;
    }
    const yi = shares[i]!.shareBytes[byteIndex]!;
    result = gf256Add(result, gf256Mul(yi, scale.value));
  }
  return securityOk(result);
}

export function shamirCombineGf256(
  threshold: number,
  shares: readonly ShamirShareV1[],
): SecurityResult<Uint8Array> {
  if (!Number.isInteger(threshold) || threshold < 2) {
    return securityErr('INVALID_INPUT', 'threshold must be at least 2');
  }
  if (shares.length < threshold) {
    return securityErr('INVALID_INPUT', 'insufficient shares');
  }
  const used = shares.slice(0, threshold);
  const len = used[0]!.shareBytes.length;
  for (const share of used) {
    if (share.shareBytes.length !== len) {
      return securityErr('INVALID_INPUT', 'share length mismatch');
    }
    if (share.shareIndex < 1 || share.shareIndex > 255) {
      return securityErr('INVALID_INPUT', 'invalid share index');
    }
  }
  const secret = new Uint8Array(len);
  for (let byteIndex = 0; byteIndex < len; byteIndex += 1) {
    const byte = lagrangeAtZero(used, byteIndex);
    if (!byte.ok) {
      return byte;
    }
    secret[byteIndex] = byte.value;
  }
  return securityOk(secret);
}