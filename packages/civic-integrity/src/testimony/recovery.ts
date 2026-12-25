import { shamirCombineGf256, type ShamirShareV1 } from '@solstice/security';

/** Whether enough shares remain to recover the data key after custodian destruction. */
export function testimonyKeyRecoverable(input: {
  readonly thresholdShares: number;
  readonly destroyedShareIndexes: ReadonlySet<number>;
  readonly totalShares: number;
}): boolean {
  const remaining = input.totalShares - input.destroyedShareIndexes.size;
  return remaining >= input.thresholdShares;
}

export function combineRemainingShares(input: {
  readonly thresholdShares: number;
  readonly totalShares: number;
  readonly sharesByIndex: ReadonlyMap<number, Uint8Array>;
  readonly destroyedShareIndexes: ReadonlySet<number>;
}): Uint8Array | null {
  if (!testimonyKeyRecoverable({
    thresholdShares: input.thresholdShares,
    destroyedShareIndexes: input.destroyedShareIndexes,
    totalShares: input.totalShares,
  })) {
    return null;
  }
  const shares: ShamirShareV1[] = [];
  for (const [shareIndex, shareBytes] of input.sharesByIndex) {
    if (!input.destroyedShareIndexes.has(shareIndex)) {
      shares.push({
        schemaVersion: 'security.shamir.share.v1',
        shareIndex,
        shareBytes,
      });
    }
  }
  const combined = shamirCombineGf256(input.thresholdShares, shares);
  return combined.ok ? combined.value : null;
}