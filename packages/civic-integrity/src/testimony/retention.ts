/**
 * Testimony retention policy (P10.8).
 * Sealed packages and wrapped shares expire; Evidence Vault keeps digests for protocol lifetime.
 */

import type { UtcInstant } from '@solstice/domain';

import { canonicalizeCegUtcInstant, requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import { effectiveRetentionDeadlineUtc } from './holds.ts';
import type { TestimonyRetentionParameterSet } from './params.ts';
import type { TestimonyMonthBucket } from './types.ts';

export type TestimonyRetentionPolicyV1 = Readonly<{
  readonly parameterSetId: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly sealedPackageRetentionYears: number;
  readonly evidenceVaultKeepsDigestsForProtocolLife: true;
  readonly publishedAggregatesImmutable: true;
}>;

export function testimonyRetentionPolicyFromParams(
  params: TestimonyRetentionParameterSet,
): TestimonyRetentionPolicyV1 {
  return Object.freeze({
    parameterSetId: params.parameterSetId,
    legalReviewState: 'RESEARCH_REQUIRED',
    sealedPackageRetentionYears: params.retentionYearsFromMonthBucket,
    evidenceVaultKeepsDigestsForProtocolLife: true,
    publishedAggregatesImmutable: true,
  });
}

/** Last UTC instant of calendar month `YYYY-MM`. */
function lastInstantOfMonthUtc(year: number, month1to12: number): UtcInstant {
  const nextMonth = month1to12 === 12 ? { y: year + 1, m: 1 } : { y: year, m: month1to12 + 1 };
  const endMs = Date.UTC(nextMonth.y, nextMonth.m - 1, 1, 0, 0, 0, 0) - 1;
  return canonicalizeCegUtcInstant(new Date(endMs).toISOString());
}

export function parseTestimonyMonthBucket(bucket: TestimonyMonthBucket): { readonly year: number; readonly month: number } {
  const m = /^(\d{4})-(\d{2})$/.exec(bucket);
  if (!m) {
    throw new TypeError(`invalid testimony month bucket ${bucket}`);
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) {
    throw new RangeError(`invalid testimony month ${month}`);
  }
  return { year, month };
}

/** Default retention end: N years after the end of the month bucket. */
export function baseRetentionExpiresUtc(input: {
  readonly monthBucket: TestimonyMonthBucket;
  readonly params: TestimonyRetentionParameterSet;
}): string {
  const { year, month } = parseTestimonyMonthBucket(input.monthBucket);
  return lastInstantOfMonthUtc(year + input.params.retentionYearsFromMonthBucket, month);
}

export function testimonyRetentionExpiredAsOf(input: {
  readonly asOfUtc: UtcInstant;
  readonly monthBucket: TestimonyMonthBucket;
  readonly params: TestimonyRetentionParameterSet;
  readonly holds: readonly import('./holds.ts').RetentionHoldV1[];
}): boolean {
  const base = baseRetentionExpiresUtc({ monthBucket: input.monthBucket, params: input.params });
  const effective = effectiveRetentionDeadlineUtc({ baseRetentionExpiresUtc: base, holds: input.holds });
  return Date.parse(input.asOfUtc) >= Date.parse(effective);
}