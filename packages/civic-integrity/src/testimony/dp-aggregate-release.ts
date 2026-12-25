/**
 * Testimony aggregate DP release (P10.7) — k-thresholded counts through privacy plane dp.ts.
 */

import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { SkyReyDpBudgetLedger } from '../privacy/dp-budget.ts';
import { SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1, type SkyReyPrivacyDpParameterSet } from '../privacy/params.ts';
import { releaseCount, type RationalEpsilon } from '../privacy/dp.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import { countEligibleTestimoniesForCell } from './aggregation-eligibility.ts';
import type { TestimonyRetentionParameterSet } from './params.ts';
import type { TestimonyTombstoneV1 } from './types.ts';
import type { PartnerHmacRegistry, WithdrawalRequestV1 } from './withdrawal.ts';

export type TestimonyDpAggregateReleaseV1 = Readonly<{
  readonly schemaVersion: 'cip.testimony.dp_aggregate_release.v1';
  readonly cellKey: string;
  readonly runStartsAtUtc: string;
  readonly trueCount: string;
  readonly releaseId: string;
  readonly dpReleaseDigest: string;
  readonly suppressed: boolean;
  readonly recordDigest: string;
}>;

export function releaseTestimonyAggregateCount(input: {
  readonly params: TestimonyRetentionParameterSet;
  readonly ledger: SkyReyDpBudgetLedger;
  readonly cellKey: string;
  readonly releaseId: string;
  readonly testimonyIds: readonly string[];
  readonly partnerIdByTestimony: ReadonlyMap<string, string>;
  readonly runStartsAtUtc: UtcInstant;
  readonly tombstones: readonly TestimonyTombstoneV1[];
  readonly withdrawals: readonly WithdrawalRequestV1[];
  readonly registry: PartnerHmacRegistry;
  readonly epsilon: RationalEpsilon;
  readonly epochSeed: Uint8Array;
}): TestimonyDpAggregateReleaseV1 {
  const runStartsAtUtc = requireCanonicalCegUtcInstant(input.runStartsAtUtc);
  const trueCount = countEligibleTestimoniesForCell({
    testimonyIds: input.testimonyIds,
    partnerIdByTestimony: input.partnerIdByTestimony,
    runStartsAtUtc,
    tombstones: input.tombstones,
    withdrawals: input.withdrawals,
    registry: input.registry,
  });
  const dpParams: SkyReyPrivacyDpParameterSet = Object.freeze({
    ...SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1,
    parameterSetId: `skyrey.testimony.dp.${input.params.parameterSetId}`,
    suppressionThresholdK: input.params.aggregateSuppressionK,
  });
  const dp = releaseCount({
    ledger: input.ledger,
    params: dpParams,
    scope: {
      datasetId: 'skyrey.testimony.aggregates',
      purposeId: 'skyrey.testimony.aggregate.count',
      epochId: runStartsAtUtc.slice(0, 10),
    },
    releaseId: input.releaseId,
    cellKey: input.cellKey,
    trueCount,
    epsilon: input.epsilon,
    epochSeed: input.epochSeed,
    releasedAtUtc: runStartsAtUtc,
  });
  const suppressed = !dp.ok || dp.release.suppressed;
  const body = {
    schemaVersion: 'cip.testimony.dp_aggregate_release.v1' as const,
    cellKey: input.cellKey,
    runStartsAtUtc,
    trueCount: trueCount.toString(10),
    releaseId: input.releaseId,
    dpReleaseDigest: dp.ok ? dp.release.recordDigest : '',
    suppressed,
  };
  return Object.freeze({
    ...body,
    recordDigest: civicRecordDigest('sunrey/civic/testimony_dp_aggregate_release/v1', body),
  });
}