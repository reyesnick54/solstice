import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import type { CivicHashDomain } from '../codec/domains.ts';
import {
  compareCodeUnit,
  ONE,
  q,
  qmul,
  ratingMinorToQ32,
  type DetRng,
} from './fixed.ts';
import {
  assertBridgeFitParams,
  DEFAULT_BRIDGE_FIT_PARAMS,
  DEFAULT_FOLD_EPOCHS,
  type PobvBridgeFitParams,
} from './params.ts';

export type BridgingRating = Readonly<{
  readonly voter: string;
  readonly claimId: string;
  /** Truth intensity in Q32.32 on [0, ONE]. */
  readonly rQ32: bigint;
}>;

export type BridgingRatingInput = Readonly<{
  readonly voter: string;
  readonly claimId: string;
  readonly ratingMinorUnits: bigint;
}>;

export function bridgingRatingFromMinor(input: BridgingRatingInput): BridgingRating {
  return Object.freeze({
    voter: input.voter,
    claimId: input.claimId,
    rQ32: ratingMinorToQ32(input.ratingMinorUnits),
  });
}

export type BridgeClaimParams = Readonly<{
  readonly muQ32: bigint;
  readonly bCQ32: bigint;
  readonly fCQ32: bigint;
}>;

export type BridgeVoterParams = Readonly<{
  readonly bVQ32: bigint;
  readonly fVQ32: bigint;
}>;

export type BridgeModel = Readonly<{
  readonly claims: ReadonlyMap<string, BridgeClaimParams>;
  readonly voters: ReadonlyMap<string, BridgeVoterParams>;
}>;

export type BridgeModelWire = Readonly<{
  readonly claimRows: readonly Readonly<{ readonly claimId: string; readonly muQ32: bigint; readonly bCQ32: bigint; readonly fCQ32: bigint }>[];
  readonly voterRows: readonly Readonly<{ readonly voter: string; readonly bVQ32: bigint; readonly fVQ32: bigint }>[];
}>;

const CORE_MODEL_DOMAIN = 'sunrey/civic/bridge_model_core/v1' as CivicHashDomain;
const FOLDED_MODEL_DOMAIN = 'sunrey/civic/bridge_model_folded/v1' as CivicHashDomain;

function encodeSignedQ64(value: bigint): Buffer {
  if (value < -(1n << 63n) || value >= 1n << 63n) {
    throw new RangeError('bridge parameter out of signed i64 range');
  }
  const unsigned = value >= 0n ? value : (1n << 64n) + value;
  return encodeU64(unsigned);
}

function encodeClaimRow(claimId: string, row: BridgeClaimParams): Buffer {
  return Buffer.concat([
    encodeString(claimId),
    encodeSignedQ64(row.muQ32),
    encodeSignedQ64(row.bCQ32),
    encodeSignedQ64(row.fCQ32),
  ]);
}

function encodeVoterRow(voter: string, row: BridgeVoterParams): Buffer {
  return Buffer.concat([
    encodeString(voter),
    encodeSignedQ64(row.bVQ32),
    encodeSignedQ64(row.fVQ32),
  ]);
}

function freezeModel(claims: Map<string, BridgeClaimParams>, voters: Map<string, BridgeVoterParams>): BridgeModel {
  return Object.freeze({
    claims: new Map([...claims.entries()].sort((a, b) => compareCodeUnit(a[0], b[0]))),
    voters: new Map([...voters.entries()].sort((a, b) => compareCodeUnit(a[0], b[0]))),
  });
}

export function bridgeModelDigest(domain: CivicHashDomain, model: BridgeModel): string {
  const claimParts = [...model.claims.entries()].map(([claimId, row]) => encodeClaimRow(claimId, row));
  const voterParts = [...model.voters.entries()].map(([voter, row]) => encodeVoterRow(voter, row));
  const payload = Buffer.concat([
    encodeU64(BigInt(claimParts.length)),
    ...claimParts,
    encodeU64(BigInt(voterParts.length)),
    ...voterParts,
  ]);
  return civicDomainDigest(domain, payload);
}

export function coreBridgeModelDigest(model: BridgeModel): string {
  return bridgeModelDigest(CORE_MODEL_DOMAIN, model);
}

export function foldedBridgeModelDigest(coreDigest: string, foldedVoters: BridgeModel): string {
  const voterParts = [...foldedVoters.voters.entries()].map(([voter, row]) => encodeVoterRow(voter, row));
  const payload = Buffer.concat([encodeString(coreDigest), encodeU64(BigInt(voterParts.length)), ...voterParts]);
  return civicDomainDigest(FOLDED_MODEL_DOMAIN, payload);
}

function sortRatings(ratings: readonly BridgingRating[]): BridgingRating[] {
  return [...ratings].sort(
    (a, b) => compareCodeUnit(a.voter, b.voter) || compareCodeUnit(a.claimId, b.claimId),
  );
}

function prediction(
  mu: bigint,
  bV: bigint,
  fV: bigint,
  bC: bigint,
  fC: bigint,
): bigint {
  return mu + bV + bC + qmul(fV, fC);
}

function applyFoldPasses(input: {
  readonly ratings: readonly BridgingRating[];
  readonly coreModel: BridgeModel;
  readonly voterWeights: ReadonlyMap<string, bigint>;
  readonly params: PobvBridgeFitParams;
  readonly epochs: number;
  readonly initialVoters: ReadonlyMap<string, BridgeVoterParams>;
}): BridgeModel {
  assertBridgeFitParams(input.params);
  const sorted = sortRatings(input.ratings);
  const voterIds = [...new Set(sorted.map((r) => r.voter))].sort(compareCodeUnit);
  const bV = new Map<string, bigint>();
  const fV = new Map<string, bigint>();
  for (const voter of voterIds) {
    const seed = input.initialVoters.get(voter);
    bV.set(voter, seed?.bVQ32 ?? 0n);
    fV.set(voter, seed?.fVQ32 ?? 0n);
  }
  const { lrQ32, regInterceptQ32, regFactorQ32 } = input.params;
  for (let epoch = 0; epoch < input.epochs; epoch += 1) {
    for (const rating of sorted) {
      const claim = input.coreModel.claims.get(rating.claimId);
      if (!claim) {
        continue;
      }
      const w = input.voterWeights.get(rating.voter) ?? ONE;
      const bVi = bV.get(rating.voter) ?? 0n;
      const fVi = fV.get(rating.voter) ?? 0n;
      const err =
        rating.rQ32 -
        prediction(claim.muQ32, bVi, fVi, claim.bCQ32, claim.fCQ32);
      const wErr = qmul(w, err);
      bV.set(rating.voter, bVi + qmul(lrQ32, wErr - qmul(regInterceptQ32, bVi)));
      fV.set(
        rating.voter,
        fVi + qmul(lrQ32, qmul(wErr, claim.fCQ32) - qmul(regFactorQ32, fVi)),
      );
    }
  }
  const voters = new Map<string, BridgeVoterParams>();
  for (const voter of voterIds) {
    voters.set(voter, Object.freeze({ bVQ32: bV.get(voter) ?? 0n, fVQ32: fV.get(voter) ?? 0n }));
  }
  return freezeModel(new Map(), voters);
}

function applyBridgePasses(input: {
  readonly ratings: readonly BridgingRating[];
  readonly voterWeights: ReadonlyMap<string, bigint>;
  readonly params: PobvBridgeFitParams;
  readonly freezeClaimParams: boolean;
  readonly initialVoters?: ReadonlyMap<string, BridgeVoterParams>;
}): BridgeModel {
  assertBridgeFitParams(input.params);
  const sorted = sortRatings(input.ratings);
  const claimIds = [...new Set(sorted.map((r) => r.claimId))].sort(compareCodeUnit);
  const voterIds = [...new Set(sorted.map((r) => r.voter))].sort(compareCodeUnit);

  const mu = new Map<string, bigint>();
  const bC = new Map<string, bigint>();
  const fC = new Map<string, bigint>();
  const bV = new Map<string, bigint>();
  const fV = new Map<string, bigint>();

  /** Claim means stay frozen at the neutral prior; consensus moves through intercepts (b_c). */
  for (const claimId of claimIds) {
    mu.set(claimId, q(1n, 2n));
    bC.set(claimId, 0n);
    fC.set(claimId, 0n);
  }
  for (const voter of voterIds) {
    const seed = input.initialVoters?.get(voter);
    bV.set(voter, seed?.bVQ32 ?? 0n);
    fV.set(voter, seed?.fVQ32 ?? 0n);
  }

  const { lrQ32, regInterceptQ32, regFactorQ32, epochs } = input.params;
  for (let epoch = 0; epoch < epochs; epoch += 1) {
    for (const rating of sorted) {
      const w = input.voterWeights.get(rating.voter) ?? ONE;
      const muC = mu.get(rating.claimId) ?? q(1n, 2n);
      const bCi = bC.get(rating.claimId) ?? 0n;
      const fCi = fC.get(rating.claimId) ?? 0n;
      const bVi = bV.get(rating.voter) ?? 0n;
      const fVi = fV.get(rating.voter) ?? 0n;
      const err = rating.rQ32 - prediction(muC, bVi, fVi, bCi, fCi);
      const wErr = qmul(w, err);
      bV.set(rating.voter, bVi + qmul(lrQ32, wErr - qmul(regInterceptQ32, bVi)));
      fV.set(
        rating.voter,
        fVi + qmul(lrQ32, qmul(wErr, fCi) - qmul(regFactorQ32, fVi)),
      );
      if (!input.freezeClaimParams) {
        bC.set(rating.claimId, bCi + qmul(lrQ32, wErr - qmul(regInterceptQ32, bCi)));
        fC.set(rating.claimId, fCi + qmul(lrQ32, qmul(wErr, fVi) - qmul(regFactorQ32, fCi)));
      }
    }
  }

  const claims = new Map<string, BridgeClaimParams>();
  for (const claimId of claimIds) {
    claims.set(claimId, Object.freeze({
      muQ32: mu.get(claimId) ?? q(1n, 2n),
      bCQ32: bC.get(claimId) ?? 0n,
      fCQ32: fC.get(claimId) ?? 0n,
    }));
  }
  const voters = new Map<string, BridgeVoterParams>();
  for (const voter of voterIds) {
    voters.set(voter, Object.freeze({ bVQ32: bV.get(voter) ?? 0n, fVQ32: fV.get(voter) ?? 0n }));
  }
  return freezeModel(claims, voters);
}

/**
 * Algorithm A5 — deterministic bridging over supplied ratings, weighted by caller-supplied Wilson lowers.
 */
export function fitBridging(input: {
  readonly ratings: readonly BridgingRating[];
  readonly voterWeights: ReadonlyMap<string, bigint>;
  readonly params?: PobvBridgeFitParams;
}): BridgeModel {
  return applyBridgePasses({
    ratings: input.ratings,
    voterWeights: input.voterWeights,
    params: input.params ?? DEFAULT_BRIDGE_FIT_PARAMS,
    freezeClaimParams: false,
  });
}

/**
 * Fold outsiders into a frozen core model (Algorithm A6). Claim parameters stay on the core model.
 */
export function foldBridgingModel(input: {
  readonly coreModel: BridgeModel;
  readonly ratings: readonly BridgingRating[];
  readonly coreVoters: ReadonlySet<string>;
  readonly voterWeights: ReadonlyMap<string, bigint>;
  readonly params?: PobvBridgeFitParams;
  readonly epochs?: number;
}): { readonly foldedVoters: BridgeModel; readonly coreDigest: string; readonly foldedDigest: string } {
  const params = input.params ?? DEFAULT_BRIDGE_FIT_PARAMS;
  const epochs = input.epochs ?? DEFAULT_FOLD_EPOCHS;
  const coreClaims = new Set(input.coreModel.claims.keys());
  const foldRatings = sortRatings(
    input.ratings.filter(
      (r) => !input.coreVoters.has(r.voter) && coreClaims.has(r.claimId),
    ),
  );
  const outsiderVoters = [...new Set(foldRatings.map((r) => r.voter))].sort(compareCodeUnit);

  const initialVoters = new Map<string, BridgeVoterParams>();
  for (const voter of outsiderVoters) {
    initialVoters.set(voter, Object.freeze({ bVQ32: 0n, fVQ32: 0n }));
  }

  const foldedOnly = applyFoldPasses({
    ratings: foldRatings,
    coreModel: input.coreModel,
    voterWeights: input.voterWeights,
    params,
    epochs,
    initialVoters,
  });

  const combinedVoters = new Map<string, BridgeVoterParams>();
  for (const [voter, row] of input.coreModel.voters) {
    if (input.coreVoters.has(voter)) {
      combinedVoters.set(voter, row);
    }
  }
  for (const [voter, row] of foldedOnly.voters) {
    combinedVoters.set(voter, row);
  }
  const foldedModel = freezeModel(new Map(input.coreModel.claims), combinedVoters);

  const coreDigest = coreBridgeModelDigest(input.coreModel);
  const foldedDigest = foldedBridgeModelDigest(coreDigest, foldedOnly);
  return Object.freeze({ foldedVoters: foldedModel, coreDigest, foldedDigest });
}

export function bridgedPredictionQ32(input: {
  readonly coreModel: BridgeModel;
  readonly foldedVoters: BridgeModel;
  readonly voter: string;
  readonly claimId: string;
}): bigint {
  const claim = input.coreModel.claims.get(input.claimId);
  if (!claim) {
    throw new TypeError('unknown claim for bridging prediction');
  }
  const voter = input.foldedVoters.voters.get(input.voter) ?? input.coreModel.voters.get(input.voter);
  const bV = voter?.bVQ32 ?? 0n;
  const fV = voter?.fVQ32 ?? 0n;
  return prediction(claim.muQ32, bV, fV, claim.bCQ32, claim.fCQ32);
}

/** Exported for tests and gate consumers. */
export function claimInterceptFromCoreModel(coreModel: BridgeModel, claimId: string): bigint | undefined {
  return coreModel.claims.get(claimId)?.bCQ32;
}

export type { DetRng };