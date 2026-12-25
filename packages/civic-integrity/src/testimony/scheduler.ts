/**
 * Replayable deletion scheduler (I6): pure function of anchored records and `asOf`.
 */

import type { UtcInstant } from '@solstice/domain';

import { canonicalizeCegUtcInstant, requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { ShareDestructionAttestationV1 } from './destruction.ts';
import type { RetentionHoldV1 } from './holds.ts';
import { effectiveRetentionDeadlineUtc } from './holds.ts';
import type { TestimonyRetentionParameterSet } from './params.ts';
import { baseRetentionExpiresUtc, testimonyRetentionExpiredAsOf } from './retention-policy.ts';
import type { TestimonyTombstoneV1 } from './types.ts';
import { verifyWithdrawalRequest, type PartnerHmacRegistry, type WithdrawalRequestV1 } from './withdrawal.ts';

export type ScheduledTestimonyRecordV1 = Readonly<{
  readonly testimonyId: string;
  readonly commitmentDigest: string;
  readonly partnerId: string;
  readonly monthBucket: import('./types.ts').TestimonyMonthBucket;
  readonly holds: readonly RetentionHoldV1[];
}>;

export type DeletionDueReason = 'RETENTION_EXPIRED' | 'WITNESS_WITHDRAWAL';

export type ScheduledDeletionV1 = Readonly<{
  readonly testimonyId: string;
  readonly commitmentDigest: string;
  readonly reason: DeletionDueReason;
  readonly dueAtUtc: string;
}>;

export type LateCustodianV1 = Readonly<{
  readonly testimonyId: string;
  readonly custodianId: string;
  readonly withdrawalRequestedAtUtc: string;
  readonly deadlineUtc: string;
}>;

export type TestimonyDeletionSchedule = Readonly<{
  readonly asOfUtc: UtcInstant;
  readonly due: readonly ScheduledDeletionV1[];
  readonly lateCustodians: readonly LateCustodianV1[];
}>;

function withdrawalDeadlineUtc(requestedAtUtc: string, params: TestimonyRetentionParameterSet): string {
  const ms = Date.parse(requestedAtUtc) + params.witnessWithdrawalDeadlineDays * 86_400_000;
  return canonicalizeCegUtcInstant(new Date(ms).toISOString());
}

function tombstonedIds(tombstones: readonly TestimonyTombstoneV1[]): ReadonlySet<string> {
  return new Set(tombstones.map((t) => t.testimonyId));
}

export function scheduleTestimonyDeletions(input: {
  readonly asOfUtc: UtcInstant;
  readonly params: TestimonyRetentionParameterSet;
  readonly records: readonly ScheduledTestimonyRecordV1[];
  readonly withdrawals: readonly WithdrawalRequestV1[];
  readonly tombstones: readonly TestimonyTombstoneV1[];
  readonly attestations: readonly ShareDestructionAttestationV1[];
  readonly custodianIdsByTestimony: ReadonlyMap<string, readonly string[]>;
  readonly registry: PartnerHmacRegistry;
}): TestimonyDeletionSchedule {
  const asOfUtc = requireCanonicalCegUtcInstant(input.asOfUtc);
  const done = tombstonedIds(input.tombstones);
  const due: ScheduledDeletionV1[] = [];
  const late: LateCustodianV1[] = [];

  const withdrawalsByTestimony = new Map<string, WithdrawalRequestV1>();
  for (const w of input.withdrawals) {
    const prev = withdrawalsByTestimony.get(w.testimonyId);
    if (!prev || w.requestedAtUtc < prev.requestedAtUtc) {
      withdrawalsByTestimony.set(w.testimonyId, w);
    }
  }

  for (const rec of input.records) {
    if (done.has(rec.testimonyId)) {
      continue;
    }
    const withdrawal = withdrawalsByTestimony.get(rec.testimonyId);
    if (withdrawal) {
      const verified = verifyWithdrawalRequest({
        request: withdrawal,
        expectedPartnerId: rec.partnerId,
        registry: input.registry,
      });
      if (!verified.ok) {
        continue;
      }
      const deadline = withdrawalDeadlineUtc(verified.request.requestedAtUtc, input.params);
      if (Date.parse(asOfUtc) >= Date.parse(deadline)) {
        due.push({
          testimonyId: rec.testimonyId,
          commitmentDigest: rec.commitmentDigest,
          reason: 'WITNESS_WITHDRAWAL',
          dueAtUtc: deadline,
        });
      } else if (Date.parse(asOfUtc) > Date.parse(verified.request.requestedAtUtc)) {
        const custodians = input.custodianIdsByTestimony.get(rec.testimonyId) ?? [];
        const destroyed = new Set(
          input.attestations.filter((a) => a.testimonyId === rec.testimonyId).map((a) => a.custodianId),
        );
        for (const custodianId of custodians) {
          if (!destroyed.has(custodianId)) {
            late.push({
              testimonyId: rec.testimonyId,
              custodianId,
              withdrawalRequestedAtUtc: verified.request.requestedAtUtc,
              deadlineUtc: deadline,
            });
          }
        }
      }
      continue;
    }
    if (
      testimonyRetentionExpiredAsOf({
        asOfUtc,
        monthBucket: rec.monthBucket,
        params: input.params,
        holds: rec.holds,
      })
    ) {
      const base = baseRetentionExpiresUtc({ monthBucket: rec.monthBucket, params: input.params });
      const effective = effectiveRetentionDeadlineUtc({ baseRetentionExpiresUtc: base, holds: rec.holds });
      due.push({
        testimonyId: rec.testimonyId,
        commitmentDigest: rec.commitmentDigest,
        reason: 'RETENTION_EXPIRED',
        dueAtUtc: effective,
      });
    }
  }

  due.sort((a, b) => (a.dueAtUtc < b.dueAtUtc ? -1 : a.dueAtUtc > b.dueAtUtc ? 1 : a.testimonyId.localeCompare(b.testimonyId)));
  late.sort((a, b) => a.testimonyId.localeCompare(b.testimonyId) || a.custodianId.localeCompare(b.custodianId));

  return Object.freeze({
    asOfUtc,
    due: Object.freeze(due),
    lateCustodians: Object.freeze(late),
  });
}