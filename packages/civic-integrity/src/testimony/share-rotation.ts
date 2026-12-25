/**
 * Proactive custodian share rotation (P10.5) using security shamirProactiveRenewGf256.
 */

import { shamirCombineGf256, shamirProactiveRenewGf256, type ShamirShareV1 } from '@solstice/security';

import { TESTIMONY_SHARE_THRESHOLD } from './constants.ts';
import { verifyTestimonyDataKeyCommitment } from './key-commitment.ts';
import { combineTestimonySharesForVerification, type TestimonyCustodianShare } from './shares.ts';

export function testimonySharesToRenewalInput(
  shares: readonly TestimonyCustodianShare[],
): readonly ShamirShareV1[] {
  return shares.map((share) =>
    Object.freeze({
      schemaVersion: 'security.shamir.share.v1' as const,
      shareIndex: share.shareIndex,
      shareBytes: share.shareBytes,
    }),
  );
}

export function renewedTestimonyCustodianShares(input: Readonly<{
  readonly shares: readonly TestimonyCustodianShare[];
  readonly setVersion: number;
  readonly keyCommitmentDigest: string;
  readonly randomCoefficient: (byteLength: number) => Uint8Array;
}>): readonly TestimonyCustodianShare[] {
  if (input.shares.length < TESTIMONY_SHARE_THRESHOLD) {
    throw new Error('insufficient shares for proactive renewal');
  }
  const shamir = testimonySharesToRenewalInput(input.shares);
  const renewed = shamirProactiveRenewGf256({
    threshold: TESTIMONY_SHARE_THRESHOLD,
    shares: shamir,
    randomCoefficient: input.randomCoefficient,
  });
  if (!renewed.ok) {
    throw new Error(renewed.error.message);
  }
  const subset = renewed.value.slice(0, TESTIMONY_SHARE_THRESHOLD);
  const combined = shamirCombineGf256(TESTIMONY_SHARE_THRESHOLD, subset);
  if (!combined.ok) {
    throw new Error(combined.error.message);
  }
  if (!verifyTestimonyDataKeyCommitment(combined.value, input.keyCommitmentDigest)) {
    throw new Error('proactive renewal changed testimony data key commitment');
  }
  const byIndex = new Map(input.shares.map((s) => [s.shareIndex, s]));
  return Object.freeze(
    renewed.value.map((share) => {
      const prior = byIndex.get(share.shareIndex);
      if (!prior) {
        throw new Error('renewed share index not in custodian set');
      }
      return Object.freeze({
        custodianId: prior.custodianId,
        setVersion: input.setVersion,
        shareIndex: share.shareIndex,
        shareBytes: share.shareBytes,
      });
    }),
  );
}

/** Simulation helper: verify renewed shares still open the same data key as before renewal. */
export function verifyRenewedSharesPreserveDataKey(input: Readonly<{
  readonly renewedShares: readonly TestimonyCustodianShare[];
  readonly keyCommitmentDigest: string;
}>): boolean {
  const dataKey = combineTestimonySharesForVerification({
    shares: input.renewedShares.slice(0, TESTIMONY_SHARE_THRESHOLD),
  });
  return verifyTestimonyDataKeyCommitment(dataKey, input.keyCommitmentDigest);
}