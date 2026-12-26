import { createHash } from 'node:crypto';

import { shamirCombineGf256, shamirSplitGf256, type ShamirShareV1 } from '@solstice/security';

/** Shamir 3-of-5 drill without importing testimony plaintext modules (P10.1 boundary). */
export function rehearseShamirCustodianLoss(secretSeed: string): Readonly<{
  readonly recoverableWithTwoLosses: boolean;
  readonly lostWithThreeLosses: boolean;
}> {
  const secret = createHash('sha256').update(secretSeed).digest();
  let coefficientCounter = 0;
  const split = shamirSplitGf256({
    threshold: 3,
    shareCount: 5,
    secret,
    randomCoefficient: (count) => {
      coefficientCounter += 1;
      return Uint8Array.from({ length: count }, (_, index) => (coefficientCounter + index) & 0xff);
    },
  });
  if (!split.ok) {
    throw new Error(split.error.message);
  }
  const sharesByIndex = new Map<number, Uint8Array>();
  for (const share of split.value) {
    sharesByIndex.set(share.shareIndex, share.shareBytes);
  }

  const combine = (destroyed: ReadonlySet<number>): boolean => {
    const remaining = 5 - destroyed.size;
    if (remaining < 3) {
      return false;
    }
    const shares: ShamirShareV1[] = [];
    for (const [shareIndex, shareBytes] of sharesByIndex) {
      if (!destroyed.has(shareIndex)) {
        shares.push({ schemaVersion: 'security.shamir.share.v1', shareIndex, shareBytes });
      }
    }
    const combined = shamirCombineGf256(3, shares);
    return combined.ok;
  };

  return Object.freeze({
    recoverableWithTwoLosses: combine(new Set([1, 5])),
    lostWithThreeLosses: !combine(new Set([1, 2, 3])),
  });
}