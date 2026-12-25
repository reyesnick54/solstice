/** Retention holds — partner-only extension; never blocks witness withdrawal. */

import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { TestimonyRetentionParameterSet } from './params.ts';

export type RetentionHoldV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.retention_hold.v1';
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly holdUntilUtc: string;
  readonly requestedAtUtc: string;
  readonly recordDigest: string;
}>;

export function sealRetentionHold(input: {
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly holdUntilUtc: UtcInstant;
  readonly requestedAtUtc: UtcInstant;
}): RetentionHoldV1 {
  const holdUntilUtc = requireCanonicalCegUtcInstant(input.holdUntilUtc);
  const requestedAtUtc = requireCanonicalCegUtcInstant(input.requestedAtUtc);
  const body = {
    schemaVersion: 'cip.testimony.retention_hold.v1' as const,
    testimonyId: input.testimonyId,
    partnerId: input.partnerId,
    holdUntilUtc,
    requestedAtUtc,
  };
  return Object.freeze({
    ...body,
    recordDigest: civicRecordDigest('sunrey/civic/testimony_retention_hold/v1', body),
  });
}

export function assertHoldWithinMax(input: {
  readonly hold: RetentionHoldV1;
  readonly registeredAtUtc: string;
  readonly params: TestimonyRetentionParameterSet;
}): void {
  const start = Date.parse(input.registeredAtUtc);
  const end = Date.parse(input.hold.holdUntilUtc);
  const maxMs = input.params.retentionHoldMaxDays * 86_400_000;
  if (end - start > maxMs) {
    throw new RangeError('retention hold exceeds lawful maximum');
  }
}

export function effectiveRetentionDeadlineUtc(input: {
  readonly baseRetentionExpiresUtc: string;
  readonly holds: readonly RetentionHoldV1[];
}): string {
  let deadline = input.baseRetentionExpiresUtc;
  for (const hold of input.holds) {
    if (hold.holdUntilUtc > deadline) {
      deadline = hold.holdUntilUtc;
    }
  }
  return deadline;
}