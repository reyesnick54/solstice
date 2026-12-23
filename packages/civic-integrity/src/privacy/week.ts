/** UTC week index for verifier credential validity (P7.2). */
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { UtcInstant } from '@solstice/domain';

const MS_PER_WEEK = 7n * 86_400_000n;

export function utcWeekIndex(atUtc: UtcInstant): number {
  const ms = BigInt(Date.parse(requireCanonicalCegUtcInstant(atUtc)));
  return Number(ms / MS_PER_WEEK);
}

export function weeksBetweenInclusive(fromUtc: UtcInstant, untilUtc: UtcInstant): number {
  const from = utcWeekIndex(fromUtc);
  const until = utcWeekIndex(untilUtc);
  if (until < from) {
    throw new RangeError('validUntilWeek before validFromWeek');
  }
  return until - from + 1;
}

/** Credential span may not exceed four weeks (P7.2). */
export const CIP_CREDENTIAL_MAX_VALIDITY_WEEKS = 4;