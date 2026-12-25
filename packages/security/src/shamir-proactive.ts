/**
 * Proactive share renewal by sub-sharing (Herzberg, Jarecki, Krawczyk, Yung 1995;
 * Desmedt and Jajodia 1997): replace each custodian share without reconstructing the
 * master secret in one place.
 */

import { shamirCombineGf256, shamirSplitGf256, type ShamirShareGf256 } from './shamir-gf256.ts';

/**
 * Given one custodian share (x_i, y), produce a fresh share for the same x_i by
 * splitting y as a sub-secret and returning the sub-share at x=1.
 */
export function proactiveRenewCustodianShare(input: {
  readonly share: ShamirShareGf256;
  readonly subThreshold: number;
  readonly subShareCount: number;
  readonly randomByte: () => number;
}): ShamirShareGf256 {
  const subShares = shamirSplitGf256({
    secret: input.share.y,
    threshold: input.subThreshold,
    shareCount: input.subShareCount,
    randomByte: input.randomByte,
  });
  const refreshed = shamirCombineGf256(subShares.slice(0, input.subThreshold));
  return Object.freeze({
    x: input.share.x,
    y: Uint8Array.from(refreshed),
  });
}