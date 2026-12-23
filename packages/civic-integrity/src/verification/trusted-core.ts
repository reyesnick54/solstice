import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import type { CivicHashDomain } from '../codec/domains.ts';
import { compareCodeUnit } from './fixed.ts';
import {
  fitBridging,
  type BridgeModel,
  type BridgingRating,
  coreBridgeModelDigest,
} from './bridging.ts';
import {
  DEFAULT_BOOTSTRAP_PARAMS,
  POV_INTERCEPT_SIGNAL_FLOOR_Q32,
  POV_TRUSTED_CORE_THRESHOLD_Q32,
  type PobvBridgeFitParams,
} from './params.ts';
import {
  buildWilsonWeightMap,
  type VerifierTrackRecord,
  wilsonLowerForVerifier,
} from './track-record.ts';

const TRUSTED_CORE_EPOCH_LEAF_DOMAIN = 'sunrey/civic/trusted_core_epoch_leaf/v1' as CivicHashDomain;
const GENESIS_CORE_RECORD_DOMAIN = 'sunrey/civic/trusted_core_genesis/v1' as CivicHashDomain;

export type TrustedCoreParams = Readonly<{
  readonly trustedCoreThresholdQ32: bigint;
  readonly minCoreTotal: number;
  readonly minCoreSize: number;
  readonly minCoreRatings: number;
}>;

export const DEFAULT_TRUSTED_CORE_PARAMS: TrustedCoreParams = DEFAULT_BOOTSTRAP_PARAMS;

export type TrustedCoreMembership = Readonly<{
  readonly epochSequence: bigint;
  readonly pseudonyms: readonly string[];
  readonly usedGenesisBootstrap: boolean;
}>;

export type GenesisCoreApproval = Readonly<{
  readonly approverId: string;
  readonly approvedAtUtc: string;
  readonly pseudonyms: readonly string[];
}>;

export type GenesisCoreRecord = Readonly<{
  readonly schemaVersion: 'cip.trusted_core_genesis.v1';
  readonly pseudonyms: readonly string[];
  readonly approvals: readonly [GenesisCoreApproval, GenesisCoreApproval];
}>;

export function trustedCoreEpochLeafDigest(input: {
  readonly epochId: string;
  readonly epochSequence: bigint;
  readonly pseudonyms: readonly string[];
}): string {
  const sorted = [...input.pseudonyms].sort(compareCodeUnit);
  const payload = Buffer.concat([
    encodeString(input.epochId),
    encodeU64(input.epochSequence),
    encodeU64(BigInt(sorted.length)),
    ...sorted.map((p) => encodeString(p)),
  ]);
  return civicDomainDigest(TRUSTED_CORE_EPOCH_LEAF_DOMAIN, payload);
}

export function genesisCoreRecordDigest(record: GenesisCoreRecord): string {
  const json = Buffer.from(JSON.stringify(record), 'utf8');
  return civicDomainDigest(GENESIS_CORE_RECORD_DOMAIN, json);
}

function assertGenesisApprovals(record: GenesisCoreRecord): void {
  const [a, b] = record.approvals;
  if (a.approverId === b.approverId) {
    throw new TypeError('genesis core requires two distinct approvers');
  }
  if (record.pseudonyms.length === 0) {
    throw new TypeError('genesis core pseudonym list must be non-empty');
  }
}

export function createGenesisCoreRecord(input: {
  readonly pseudonyms: readonly string[];
  readonly approvals: readonly [GenesisCoreApproval, GenesisCoreApproval];
}): GenesisCoreRecord {
  const record = Object.freeze({
    schemaVersion: 'cip.trusted_core_genesis.v1' as const,
    pseudonyms: Object.freeze([...input.pseudonyms].sort(compareCodeUnit)),
    approvals: input.approvals,
  });
  assertGenesisApprovals(record);
  return record;
}

export function selectTrustedCoreForEpoch(input: {
  readonly epochSequence: bigint;
  readonly trackRecords: readonly VerifierTrackRecord[];
  readonly params?: TrustedCoreParams;
  readonly genesis?: GenesisCoreRecord | null;
  readonly previousMembership?: TrustedCoreMembership | null;
}): TrustedCoreMembership {
  const params = input.params ?? DEFAULT_TRUSTED_CORE_PARAMS;
  if (input.previousMembership && input.previousMembership.epochSequence >= input.epochSequence) {
    throw new RangeError('trusted core promotion only at epoch boundaries');
  }
  const qualifying = input.trackRecords
    .filter(
      (row) =>
        wilsonLowerForVerifier(row) >= params.trustedCoreThresholdQ32 &&
        row.trials > 0n,
    )
    .map((row) => row.pseudonym)
    .sort(compareCodeUnit);

  if (qualifying.length >= params.minCoreTotal) {
    return Object.freeze({
      epochSequence: input.epochSequence,
      pseudonyms: qualifying,
      usedGenesisBootstrap: false,
    });
  }

  if (!input.genesis) {
    return Object.freeze({
      epochSequence: input.epochSequence,
      pseudonyms: qualifying,
      usedGenesisBootstrap: false,
    });
  }
  assertGenesisApprovals(input.genesis);
  const bootstrap = [...input.genesis.pseudonyms].sort(compareCodeUnit);
  return Object.freeze({
    epochSequence: input.epochSequence,
    pseudonyms: bootstrap,
    usedGenesisBootstrap: true,
  });
}

export function genesisBootstrapRetired(input: {
  readonly membership: TrustedCoreMembership;
  readonly trackRecords: readonly VerifierTrackRecord[];
  readonly params?: TrustedCoreParams;
}): boolean {
  if (!input.membership.usedGenesisBootstrap) {
    return false;
  }
  const params = input.params ?? DEFAULT_TRUSTED_CORE_PARAMS;
  const qualifying = input.trackRecords
    .filter((row) => wilsonLowerForVerifier(row) >= params.trustedCoreThresholdQ32)
    .map((row) => row.pseudonym);
  return qualifying.length >= params.minCoreSize;
}

export function fitTrustedCoreBridgingModel(input: {
  readonly corePseudonyms: ReadonlySet<string>;
  readonly ratings: readonly BridgingRating[];
  readonly trackRecords: readonly VerifierTrackRecord[];
  readonly params?: PobvBridgeFitParams;
}): { readonly model: BridgeModel; readonly digest: string } {
  const weights = buildWilsonWeightMap(input.trackRecords);
  const coreRatings = input.ratings.filter((r) => input.corePseudonyms.has(r.voter));
  const model = fitBridging(
    input.params === undefined
      ? { ratings: coreRatings, voterWeights: weights }
      : { ratings: coreRatings, voterWeights: weights, params: input.params },
  );
  return Object.freeze({ model, digest: coreBridgeModelDigest(model) });
}

export function countCoreRatingsForClaim(
  ratings: readonly BridgingRating[],
  corePseudonyms: ReadonlySet<string>,
  claimId: string,
): number {
  const voters = new Set<string>();
  for (const rating of ratings) {
    if (rating.claimId === claimId && corePseudonyms.has(rating.voter)) {
      voters.add(rating.voter);
    }
  }
  return voters.size;
}

/**
 * Gate-facing intercept: core model b_c only. Returns `null` when core support is below `minCoreRatings`
 * (claim stays OPEN for intercept purposes).
 */
export function trustedCoreClaimIntercept(input: {
  readonly coreModel: BridgeModel;
  readonly claimId: string;
  readonly coreRatingCount: number;
  readonly minCoreRatings?: number;
}): bigint | null {
  const minCoreRatings = input.minCoreRatings ?? DEFAULT_TRUSTED_CORE_PARAMS.minCoreRatings;
  if (input.coreRatingCount < minCoreRatings) {
    return null;
  }
  const row = input.coreModel.claims.get(input.claimId);
  if (!row) {
    return null;
  }
  return row.bCQ32;
}

export {
  POV_TRUSTED_CORE_THRESHOLD_Q32,
  POV_INTERCEPT_SIGNAL_FLOOR_Q32,
};