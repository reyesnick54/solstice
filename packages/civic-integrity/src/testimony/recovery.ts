import { shamirCombineShares } from '@solstice/security';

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
  const remaining = new Map<number, Uint8Array>();
  for (const [idx, bytes] of input.sharesByIndex) {
    if (!input.destroyedShareIndexes.has(idx)) {
      remaining.set(idx, bytes);
    }
  }
  try {
    return shamirCombineShares({ threshold: input.thresholdShares, shares: remaining });
  } catch {
    return null;
  }
}