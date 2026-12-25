/**
 * Proactive share renewal by sub-sharing (Herzberg, Jarecki, Krawczyk, Yung 1995; Desmedt and Jajodia 1997).
 * Refreshes shares without changing the reconstructed secret.
 */

import type { SecurityResult } from './errors.ts';
import { securityErr, securityOk } from './errors.ts';
import { gf256Add, gf256Mul, type ShamirShareV1 } from './shamir-gf256.ts';

export type ShamirRenewInput = Readonly<{
  readonly threshold: number;
  readonly shares: readonly ShamirShareV1[];
  readonly randomCoefficient: (byteLength: number) => Uint8Array;
}>;

function evalZeroPoly(coefficients: readonly number[], x: number): number {
  let result = 0;
  for (let power = coefficients.length - 1; power >= 0; power -= 1) {
    result = gf256Add(gf256Mul(result, x), coefficients[power]!);
  }
  return result;
}

/**
 * Each holder contributes a zero-constant polynomial of degree threshold-1; holders add incoming evaluations.
 * Share indices must be unique and match the original set (1..n).
 */
export function shamirProactiveRenewGf256(input: ShamirRenewInput): SecurityResult<readonly ShamirShareV1[]> {
  const { threshold, shares } = input;
  if (shares.length < threshold) {
    return securityErr('INVALID_INPUT', 'insufficient shares for renewal');
  }
  const byteLen = shares[0]!.shareBytes.length;
  const indexSet = shares.map((s) => s.shareIndex).sort((a, b) => a - b);
  for (let i = 1; i < indexSet.length; i += 1) {
    if (indexSet[i] === indexSet[i - 1]) {
      return securityErr('INVALID_INPUT', 'duplicate share index');
    }
  }

  const deltas = new Map<number, Uint8Array>();
  for (const share of shares) {
    deltas.set(share.shareIndex, new Uint8Array(byteLen));
  }

  for (const contributor of shares) {
    for (let byteIndex = 0; byteIndex < byteLen; byteIndex += 1) {
      const coeffs = new Array<number>(threshold);
      coeffs[0] = 0;
      if (threshold > 1) {
        const random = input.randomCoefficient(threshold - 1);
        for (let k = 1; k < threshold; k += 1) {
          coeffs[k] = random[k - 1]!;
        }
      }
      for (const recipient of shares) {
        const evalAt = evalZeroPoly(coeffs, recipient.shareIndex);
        const delta = deltas.get(recipient.shareIndex)!;
        delta[byteIndex] = gf256Add(delta[byteIndex]!, evalAt);
      }
    }
  }

  const renewed: ShamirShareV1[] = shares.map((share) => {
    const delta = deltas.get(share.shareIndex)!;
    const bytes = new Uint8Array(byteLen);
    for (let i = 0; i < byteLen; i += 1) {
      bytes[i] = gf256Add(share.shareBytes[i]!, delta[i]!);
    }
    return Object.freeze({
      schemaVersion: 'security.shamir.share.v1' as const,
      shareIndex: share.shareIndex,
      shareBytes: bytes,
    });
  });
  return securityOk(Object.freeze(renewed));
}