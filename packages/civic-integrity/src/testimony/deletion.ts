import { testimonyDeletionThresholdMet, type ShareDestructionAttestationV1 } from './destruction.ts';
import type { SealedPackageStore } from './store.ts';
import { sealTestimonyTombstone } from './tombstone.ts';
import type { UtcInstant } from '@solstice/domain';

import type { TestimonyRetentionParameterSet } from './params.ts';
import type { TestimonyTombstoneReason, TestimonyTombstoneV1 } from './types.ts';

export type TestimonyDeletionOutcome =
  | Readonly<{ readonly completed: false }>
  | Readonly<{ readonly completed: true; readonly tombstone: TestimonyTombstoneV1; readonly packageDeleted: boolean }>;

export function tryCompleteTestimonyDeletion(input: {
  readonly testimonyId: string;
  readonly commitmentDigest: string;
  readonly reason: TestimonyTombstoneReason;
  readonly completedAtUtc: UtcInstant;
  readonly attestations: readonly ShareDestructionAttestationV1[];
  readonly params: TestimonyRetentionParameterSet;
  readonly store: SealedPackageStore;
  readonly existingTombstones: readonly TestimonyTombstoneV1[];
}): TestimonyDeletionOutcome {
  if (input.existingTombstones.some((t) => t.testimonyId === input.testimonyId)) {
    return { completed: false };
  }
  const relevant = input.attestations.filter((a) => a.testimonyId === input.testimonyId);
  if (
    !testimonyDeletionThresholdMet({
      commitmentDigest: input.commitmentDigest,
      attestations: relevant,
      thresholdShares: input.params.thresholdShares,
      totalShares: input.params.totalShares,
    })
  ) {
    return { completed: false };
  }
  const uniqueAttestations = Object.freeze(
    [...new Map(relevant.map((a) => [a.shareIndex, a] as const)).values()],
  );
  const tombstone = sealTestimonyTombstone({
    commitmentDigest: input.commitmentDigest,
    testimonyId: input.testimonyId,
    reason: input.reason,
    completedAtUtc: input.completedAtUtc,
    attestations: uniqueAttestations,
  });
  const packageDeleted = input.store.deleteByTestimonyId(input.testimonyId);
  return { completed: true, tombstone, packageDeleted };
}