/** Exclude tombstoned or withdrawn testimony from aggregation runs starting after withdrawal. */

import type { UtcInstant } from '@solstice/domain';

import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { TestimonyTombstoneV1 } from './types.ts';
import type { PartnerHmacRegistry, WithdrawalRequestV1 } from './withdrawal.ts';
import { verifyWithdrawalRequest } from './withdrawal.ts';

export function isTestimonyExcludedFromAggregationRun(input: {
  readonly testimonyId: string;
  readonly partnerId: string;
  readonly runStartsAtUtc: UtcInstant;
  readonly tombstones: readonly TestimonyTombstoneV1[];
  readonly withdrawals: readonly WithdrawalRequestV1[];
  readonly registry: PartnerHmacRegistry;
}): boolean {
  const runAt = requireCanonicalCegUtcInstant(input.runStartsAtUtc);
  if (input.tombstones.some((t) => t.testimonyId === input.testimonyId)) {
    return true;
  }
  for (const request of input.withdrawals) {
    if (request.testimonyId !== input.testimonyId) {
      continue;
    }
    const verified = verifyWithdrawalRequest({
      request,
      expectedPartnerId: input.partnerId,
      registry: input.registry,
    });
    if (verified.ok && Date.parse(verified.request.requestedAtUtc) <= Date.parse(runAt)) {
      return true;
    }
  }
  return false;
}

export function countEligibleTestimoniesForCell(input: {
  readonly testimonyIds: readonly string[];
  readonly partnerIdByTestimony: ReadonlyMap<string, string>;
  readonly runStartsAtUtc: UtcInstant;
  readonly tombstones: readonly TestimonyTombstoneV1[];
  readonly withdrawals: readonly WithdrawalRequestV1[];
  readonly registry: PartnerHmacRegistry;
}): bigint {
  let count = 0n;
  for (const id of input.testimonyIds) {
    const partnerId = input.partnerIdByTestimony.get(id);
    if (!partnerId) continue;
    if (
      !isTestimonyExcludedFromAggregationRun({
        testimonyId: id,
        partnerId,
        runStartsAtUtc: input.runStartsAtUtc,
        tombstones: input.tombstones,
        withdrawals: input.withdrawals,
        registry: input.registry,
      })
    ) {
      count += 1n;
    }
  }
  return count;
}