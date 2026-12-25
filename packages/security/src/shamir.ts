/**
 * Shamir secret sharing over GF(2^8) (Shamir 1979), byte-independent polynomials.
 * Reduction polynomial 0x11B as in SLIP-0039 / Vault transit.
 */

import { gf256Add, gf256Div, gf256EvalPoly, gf256Mul } from './gf256.ts';

export type ShamirShareSet = Readonly<{
  readonly threshold: number;
  readonly shareCount: number;
  /** 1-indexed custodian share id → share bytes (same length as secret). */
  readonly shares: ReadonlyMap<number, Uint8Array>;
}>;

export type RandomBytePort = () => number;

export function shamirSplitSecret(input: {
  readonly secret: Uint8Array;
  readonly threshold: number;
  readonly shareCount: number;
  readonly randomByte: RandomBytePort;
}): ShamirShareSet {
  const { secret, threshold, shareCount, randomByte } = input;
  if (threshold < 1 || shareCount < threshold) {
    throw new RangeError('shamirSplitSecret: need 1 <= threshold <= shareCount');
  }
  const shares = new Map<number, Uint8Array>();
  for (let id = 1; id <= shareCount; id += 1) {
    shares.set(id, new Uint8Array(secret.length));
  }
  for (let i = 0; i < secret.length; i += 1) {
    const coeffs = new Array<number>(threshold);
    coeffs[0] = secret[i]! & 0xff;
    for (let j = 1; j < threshold; j += 1) {
      coeffs[j] = randomByte() & 0xff;
    }
    for (let id = 1; id <= shareCount; id += 1) {
      shares.get(id)![i] = gf256EvalPoly(coeffs, id);
    }
  }
  return Object.freeze({ threshold, shareCount, shares });
}

/** Lagrange reconstruction at x=0 from distinct 1-indexed shares. */
export function shamirCombineShares(input: {
  readonly threshold: number;
  readonly shares: ReadonlyMap<number, Uint8Array>;
}): Uint8Array {
  const ids = [...input.shares.keys()].sort((a, b) => a - b);
  if (ids.length < input.threshold) {
    throw new RangeError('shamirCombineShares: insufficient shares');
  }
  const use = ids.slice(0, input.threshold);
  const len = input.shares.get(use[0]!)!.length;
  for (const id of use) {
    if (input.shares.get(id)!.length !== len) {
      throw new RangeError('shamirCombineShares: share length mismatch');
    }
  }
  const secret = new Uint8Array(len);
  for (let byteIdx = 0; byteIdx < len; byteIdx += 1) {
    let value = 0;
    for (let j = 0; j < use.length; j += 1) {
      const xj = use[j]!;
      let basis = 1;
      for (let m = 0; m < use.length; m += 1) {
        if (m === j) continue;
        const xm = use[m]!;
        basis = gf256Mul(basis, gf256Div(xm, gf256Add(xm, xj)));
      }
      const yj = input.shares.get(xj)![byteIdx]! & 0xff;
      value = gf256Add(value, gf256Mul(yj, basis));
    }
    secret[byteIdx] = value;
  }
  return secret;
}