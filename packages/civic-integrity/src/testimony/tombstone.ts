import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { ShareDestructionAttestationV1 } from './destruction.ts';
import type { TestimonyTombstoneReason, TestimonyTombstoneV1 } from './types.ts';

export function sealTestimonyTombstone(input: {
  readonly commitmentDigest: string;
  readonly testimonyId: string;
  readonly reason: TestimonyTombstoneReason;
  readonly completedAtUtc: UtcInstant;
  readonly attestations: readonly ShareDestructionAttestationV1[];
}): TestimonyTombstoneV1 {
  const completedAtUtc = requireCanonicalCegUtcInstant(input.completedAtUtc);
  const attestationDigests = Object.freeze(
    input.attestations.map((a) => a.recordDigest).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  const body = {
    schemaVersion: 'cip.testimony.tombstone.v1' as const,
    commitmentDigest: input.commitmentDigest,
    testimonyId: input.testimonyId,
    reason: input.reason,
    completedAtUtc,
    attestationDigests,
  };
  return Object.freeze({
    ...body,
    recordDigest: civicRecordDigest('sunrey/civic/testimony_tombstone/v1', body),
  });
}

export function civicTestimonyTombstoneAnchorPurpose(testimonyId: string): string {
  return `cip.testimony.tombstone.anchor:${testimonyId}`;
}