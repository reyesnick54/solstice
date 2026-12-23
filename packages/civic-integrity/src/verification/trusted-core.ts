import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { civicEvidenceBatchRoot } from '../evidence/merkle.ts';
import {
  type BridgingModel,
  type BridgingParams,
  type BridgingRating,
  DEFAULT_BRIDGING_PARAMS,
  fitBridging,
  foldedBridgingModelDigest,
  predictBridging,
} from './bridging.ts';
import { compareCodeUnits, q, qmul } from './fixed.ts';
import { wilsonLower, type TrackRecordCounters } from './track-record.ts';

export type TrustedCoreParams = Readonly<{
  readonly trustedCoreThreshold: bigint;
  readonly minCoreTotal: number;
  readonly minCoreRatings: number;
  readonly minCoreSize: number;
  readonly foldEpochs: number;
}>;

export const DEFAULT_TRUSTED_CORE_PARAMS: TrustedCoreParams = Object.freeze({
  trustedCoreThreshold: q(60n, 100n),
  minCoreTotal: 30,
  minCoreRatings: 7,
  minCoreSize: 30,
  foldEpochs: 120,
});

/** v2: assignment k=21 means a claim sees fewer core ballots than the v1 everyone-rates world. */
export const DEFAULT_TRUSTED_CORE_PARAMS_V2: TrustedCoreParams = Object.freeze({
  ...DEFAULT_TRUSTED_CORE_PARAMS,
  minCoreRatings: 5,
  foldEpochs: 160,
});

export type TrustedCoreMembership = Readonly<{
  readonly epoch: string;
  readonly members: readonly string[];
  /** True once minCoreSize verifiers qualify on their own and the genesis list is no longer used. */
  readonly genesisRetired: boolean;
  readonly membershipDigest: string;
}>;

export type GenesisCoreList = Readonly<{
  readonly approvers: readonly string[];
  readonly pseudonyms: readonly string[];
  readonly listDigest: string;
}>;

export type FoldedBridgingModel = Readonly<{
  readonly coreModel: BridgingModel;
  readonly bV: ReadonlyMap<string, bigint>;
  readonly fV: ReadonlyMap<string, bigint>;
  readonly digest: string;
}>;

/**
 * Core for an epoch: verifiers whose Wilson lower bound at the start of the epoch is at least
 * trustedCoreThreshold AND whose total resolved count is at least minCoreTotal. While fewer than
 * minCoreSize qualify on their own, the two-approver genesis list is added (testnet bootstrap);
 * once minCoreSize qualify, the genesis list retires and is no longer used.
 */
export function selectTrustedCoreMembership(input: Readonly<{
  readonly epoch: string;
  readonly counters: ReadonlyMap<string, TrackRecordCounters>;
  readonly params?: TrustedCoreParams;
  readonly genesis?: GenesisCoreList | null;
}>): TrustedCoreMembership {
  const params = input.params ?? DEFAULT_TRUSTED_CORE_PARAMS;
  const qualified = [...input.counters.entries()]
    .filter(
      ([, c]) =>
        c.total >= BigInt(params.minCoreTotal) &&
        wilsonLower(c.correct, c.total) >= params.trustedCoreThreshold,
    )
    .map(([p]) => p)
    .sort(compareCodeUnits);
  const genesisRetired = qualified.length >= params.minCoreSize;
  let members = qualified;
  if (!genesisRetired && input.genesis && input.genesis.pseudonyms.length > 0) {
    members = [...new Set([...qualified, ...input.genesis.pseudonyms])].sort(compareCodeUnits);
  }
  const membershipDigest = civicRecordDigest('sunrey/civic/trusted_core_membership/v1', {
    epoch: input.epoch,
    members,
    genesisListDigest: genesisRetired || !input.genesis ? '' : input.genesis.listDigest,
  });
  return Object.freeze({ epoch: input.epoch, members: Object.freeze(members), genesisRetired, membershipDigest });
}

/**
 * Append-only per-epoch core membership. Membership for an epoch is sealed once, from the track
 * records as they stood at the epoch boundary, and never changes mid-epoch.
 */
export class TrustedCoreLedger {
  private readonly sealed = new Map<string, TrustedCoreMembership>();

  sealEpoch(input: Parameters<typeof selectTrustedCoreMembership>[0]): TrustedCoreMembership {
    if (this.sealed.has(input.epoch)) {
      throw new Error(`trusted core for ${input.epoch} is already sealed; membership changes only at epoch boundaries`);
    }
    const membership = selectTrustedCoreMembership(input);
    this.sealed.set(input.epoch, membership);
    return membership;
  }

  membershipFor(epoch: string): TrustedCoreMembership | undefined {
    return this.sealed.get(epoch);
  }
}

export function fitCoreBridging(
  ratings: readonly BridgingRating[],
  coreMembers: ReadonlySet<string>,
  beaconSeed: Uint8Array,
  weights: ReadonlyMap<string, bigint>,
  bridgeParams: BridgingParams = DEFAULT_BRIDGING_PARAMS,
): BridgingModel {
  const coreRatings = ratings.filter((r) => coreMembers.has(r.voter));
  const coreWeights = new Map<string, bigint>();
  for (const voter of coreMembers) {
    const w = weights.get(voter);
    if (w !== undefined) {
      coreWeights.set(voter, w);
    }
  }
  return fitBridging(coreRatings, beaconSeed, bridgeParams, coreWeights);
}

export function foldBridgingModel(
  coreModel: BridgingModel,
  ratings: readonly BridgingRating[],
  coreMembers: ReadonlySet<string>,
  foldEpochs: number = DEFAULT_TRUSTED_CORE_PARAMS.foldEpochs,
  lr: bigint = DEFAULT_BRIDGING_PARAMS.lr,
  regIntercept: bigint = DEFAULT_BRIDGING_PARAMS.regIntercept,
  regFactor: bigint = DEFAULT_BRIDGING_PARAMS.regFactor,
): FoldedBridgingModel {
  const bV = new Map(coreModel.bV);
  const fV = new Map(coreModel.fV);
  const coreClaims = new Set(coreModel.bC.keys());

  const extensionRatings = [...ratings]
    .filter((r) => !coreMembers.has(r.voter) && coreClaims.has(r.claimId))
    .sort((a, b) => compareCodeUnits(a.voter, b.voter) || compareCodeUnits(a.claimId, b.claimId));

  for (const r of extensionRatings) {
    if (!bV.has(r.voter)) {
      bV.set(r.voter, 0n);
      fV.set(r.voter, 0n);
    }
  }

  for (let pass = 0; pass < foldEpochs; pass += 1) {
    for (const x of extensionRatings) {
      const b_v = bV.get(x.voter)!;
      const f_v = fV.get(x.voter)!;
      const b_c = coreModel.bC.get(x.claimId)!;
      const f_c = coreModel.fC.get(x.claimId)!;
      const pred = coreModel.mu + b_v + b_c + qmul(f_v, f_c);
      const err = x.r - pred;
      bV.set(x.voter, b_v + qmul(lr, err - qmul(regIntercept, b_v)));
      fV.set(x.voter, f_v + qmul(lr, qmul(err, f_c) - qmul(regFactor, f_v)));
    }
  }

  const frozenBv = Object.freeze(bV) as ReadonlyMap<string, bigint>;
  const frozenFv = Object.freeze(fV) as ReadonlyMap<string, bigint>;
  const digest = foldedBridgingModelDigest(coreModel.digest, { bV: frozenBv, fV: frozenFv });
  return Object.freeze({
    coreModel,
    bV: frozenBv,
    fV: frozenFv,
    digest,
  });
}

export function mergedFoldedModel(folded: FoldedBridgingModel): BridgingModel {
  return Object.freeze({
    mu: folded.coreModel.mu,
    bV: folded.bV,
    bC: folded.coreModel.bC,
    fV: folded.fV,
    fC: folded.coreModel.fC,
    digest: folded.digest,
  });
}

export function claimIntercept(
  coreModel: BridgingModel,
  claimId: string,
  coreRatingsCount: number,
  minCoreRatings: number = DEFAULT_TRUSTED_CORE_PARAMS.minCoreRatings,
): bigint | null {
  if (coreRatingsCount < minCoreRatings) {
    return null;
  }
  return coreModel.bC.get(claimId) ?? null;
}

export function countCoreRatings(ratings: readonly BridgingRating[], coreMembers: ReadonlySet<string>, claimId: string): number {
  return ratings.filter((r) => r.claimId === claimId && coreMembers.has(r.voter)).length;
}

export function predictFolded(folded: FoldedBridgingModel, voter: string, claimId: string): bigint {
  return predictBridging(mergedFoldedModel(folded), voter, claimId);
}

/** One prior epoch of core ratings, keyed by recordPseudonym so the window survives psi rotation. */
export type RollingCoreWindowEpoch = Readonly<{
  readonly epochId: string;
  readonly ballotDigest: string;
  readonly ratings: readonly BridgingRating[];
}>;

export function rollingWindowEpochDigest(epoch: RollingCoreWindowEpoch): string {
  const ratings = [...epoch.ratings].sort(
    (a, b) => compareCodeUnits(a.claimId, b.claimId) || compareCodeUnits(a.voter, b.voter),
  );
  return civicRecordDigest('sunrey/civic/rolling_window_epoch/v1', {
    epochId: epoch.epochId,
    ballotDigest: epoch.ballotDigest,
    ratings: ratings.map((r) => ({ voter: r.voter, claimId: r.claimId, r: r.r.toString(10) })),
  });
}

/** Sorted Merkle root of the last W window-epoch digests plus the current epoch digest. */
export function rollingWindowDigest(window: readonly RollingCoreWindowEpoch[], currentBallotDigest: string): string {
  const leaves = [
    ...window.map((epoch) => rollingWindowEpochDigest(epoch)),
    civicDomainDigest(
      'sunrey/civic/rolling_window/v1',
      encodeString(currentBallotDigest),
    ),
  ];
  return civicEvidenceBatchRoot([...leaves].sort(compareCodeUnits));
}

/**
 * Ratings the v2 core model is fit on: last W sealed window epochs plus the current epoch,
 * restricted to current trusted-core recordPseudonyms.
 */
export function rollingCoreRatings(input: Readonly<{
  readonly currentRatings: readonly BridgingRating[];
  readonly coreRecordPseudonyms: ReadonlySet<string>;
  readonly window: readonly RollingCoreWindowEpoch[];
  readonly windowEpochs: number;
}>): BridgingRating[] {
  const take = Math.max(0, input.windowEpochs);
  const prior = take === 0 ? [] : input.window.slice(-take);
  const out: BridgingRating[] = [];
  for (const epoch of prior) {
    for (const rating of epoch.ratings) {
      if (input.coreRecordPseudonyms.has(rating.voter)) {
        out.push(rating);
      }
    }
  }
  for (const rating of input.currentRatings) {
    if (input.coreRecordPseudonyms.has(rating.voter)) {
      out.push(rating);
    }
  }
  return out;
}

export function recordGenesisCoreList(pseudonyms: readonly string[], approvers: readonly string[]): GenesisCoreList {
  const sortedApprovers = [...new Set(approvers)].sort(compareCodeUnits);
  if (sortedApprovers.length < 2) {
    throw new Error('genesis core list requires two approvers');
  }
  const listDigest = civicRecordDigest('sunrey/civic/genesis_core_list/v1', {
    pseudonyms: [...pseudonyms].sort(compareCodeUnits),
    approvers: sortedApprovers,
  });
  return Object.freeze({
    approvers: sortedApprovers,
    pseudonyms: [...pseudonyms].sort(compareCodeUnits),
    listDigest,
  });
}