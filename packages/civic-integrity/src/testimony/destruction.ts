/** ShareDestructionAttestation — crypto-shredding proof (P10.5). */

import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';

export type ShareDestructionAttestationV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.share_destruction.v1';
  readonly commitmentDigest: string;
  readonly testimonyId: string;
  readonly custodianId: string;
  readonly shareIndex: number;
  readonly destroyedAtUtc: string;
  readonly recordDigest: string;
}>;

export function sealShareDestructionAttestation(input: {
  readonly commitmentDigest: string;
  readonly testimonyId: string;
  readonly custodianId: string;
  readonly shareIndex: number;
  readonly destroyedAtUtc: UtcInstant;
}): ShareDestructionAttestationV1 {
  const destroyedAtUtc = requireCanonicalCegUtcInstant(input.destroyedAtUtc);
  const body = {
    schemaVersion: 'cip.testimony.share_destruction.v1' as const,
    commitmentDigest: input.commitmentDigest,
    testimonyId: input.testimonyId,
    custodianId: input.custodianId,
    shareIndex: input.shareIndex,
    destroyedAtUtc,
  };
  return Object.freeze({
    ...body,
    recordDigest: civicRecordDigest('sunrey/civic/testimony_share_destruction/v1', body),
  });
}

/** Distinct Shamir share indexes destroyed for a commitment (replay-safe). */
export function countDestructionAttestationsFor(
  commitmentDigest: string,
  attestations: readonly ShareDestructionAttestationV1[],
): number {
  const destroyedShareIndexes = new Set<number>();
  for (const a of attestations) {
    if (a.commitmentDigest === commitmentDigest) {
      destroyedShareIndexes.add(a.shareIndex);
    }
  }
  return destroyedShareIndexes.size;
}

export function testimonyDeletionThresholdMet(input: {
  readonly commitmentDigest: string;
  readonly attestations: readonly ShareDestructionAttestationV1[];
  readonly thresholdShares: number;
  readonly totalShares: number;
}): boolean {
  const n = input.totalShares;
  const t = input.thresholdShares;
  const destroyed = countDestructionAttestationsFor(input.commitmentDigest, input.attestations);
  return destroyed >= n - t + 1;
}