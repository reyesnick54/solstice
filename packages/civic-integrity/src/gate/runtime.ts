/**
 * Wave 6 verification gate runtime (P6.8): the only caller of issueGateDecision.
 *
 * Inputs are the epoch's revealed ballots, track records and sealed trusted-core membership.
 * The runtime runs the real PoBV pipeline once per epoch:
 *   core model (A6, weighted by Wilson lower bounds, core voters only)
 *   → fold-in of everyone else on frozen claim parameters (A6b)
 *   → correlated-surprise clusters and exact gamma / iota influence caps (A8)
 * and then evaluates ADR-0053 C1–C6 per claim. Claim intercepts are read only from the core model.
 */

import { asUtcInstant, type Result } from '@solstice/domain';

import { digestGateDecision, type CivicGateDecisionRecordV1 } from '../codec/records.ts';
import type { ClaimStatusChangedPayloadV1 } from '../events/types.ts';
import type { CivicSourceRegistry } from '../sources/registry.ts';
import { isCipSubjectKind } from '../subjects.ts';
import type { Claim, ClaimStatus } from '../status/status.ts';
import { applyTransition, type TransitionRefusal } from '../status/transitions.ts';
import { type BridgingModel, type BridgingParams, type BridgingRating, DEFAULT_BRIDGING_PARAMS, DEFAULT_BRIDGING_PARAMS_V2 } from '../verification/bridging.ts';
import {
  type CollusionParams,
  type CollusionParamsV2,
  DEFAULT_COLLUSION_PARAMS,
  detectCollusionAndCapInfluence,
  detectCollusionAndCapInfluenceV2,
} from '../verification/collusion.ts';
import { compareCodeUnits, ONE, qdiv, qmul } from '../verification/fixed.ts';
import {
  isVerificationParamsV2,
  type SkyreyVerificationParameterSet,
  type SkyreyVerificationParameterSetV1,
  type SkyreyVerificationParameterSetV2,
} from '../verification/params.ts';
import { type TrackRecordCounters, wilsonLower } from '../verification/track-record.ts';
import {
  claimIntercept,
  countCoreRatings,
  DEFAULT_TRUSTED_CORE_PARAMS,
  DEFAULT_TRUSTED_CORE_PARAMS_V2,
  fitCoreBridging,
  foldBridgingModel,
  mergedFoldedModel,
  rollingCoreRatings,
  rollingWindowDigest,
  type FoldedBridgingModel,
  type RollingCoreWindowEpoch,
  type TrustedCoreMembership,
  type TrustedCoreParams,
} from '../verification/trusted-core.ts';
import { gateDecisionRef, issueGateDecision, type GateConditionResults, type GateDecision } from './decision.ts';
import { workPackagePassesI3 } from './i3-scan.ts';

/** A revealed ballot as the gate sees it: pseudonymous, no identity fields (I3). */
export type GateRevealedBallot = Readonly<{
  readonly claimId: string;
  readonly nullifier: string;
  readonly epochPseudonym: string;
  readonly rating: bigint;
  readonly revealState: 'REVEALED' | 'NON_REVEAL';
}>;

/** One registered verifier for this epoch (from the epoch registry). */
export type GateVerifierEntry = Readonly<{
  readonly epochPseudonym: string;
  readonly recordPseudonym: string;
  readonly issuerId: string;
}>;

export type SourceRevisionAdmissionIndex = Readonly<{
  readonly revisionDigestBySnapshotId: ReadonlyMap<string, string>;
  readonly admittedRevisionDigestsBySource: ReadonlyMap<string, ReadonlySet<string>>;
}>;

export type GateClaimContext = Readonly<{
  readonly claim: Claim;
  readonly subjectKind: string;
  readonly sourceId: string;
  readonly citedSnapshotIds: readonly string[];
  readonly challengeWindowOpenedAtUtc: string;
  readonly successfulChallenge: boolean;
  /** Records sealed with this claim's work package; scanned for identity fields (C6). */
  readonly workPackageRecords: readonly Record<string, unknown>[];
}>;

export type GateEpochInput = Readonly<{
  readonly epochId: string;
  readonly epochReference: string;
  readonly nowUtc: string;
  readonly beaconSeed: Uint8Array;
  readonly params: SkyreyVerificationParameterSet;
  readonly bridgingParams?: BridgingParams;
  readonly trustedCoreParams?: TrustedCoreParams;
  readonly collusionParams?: CollusionParams;
  readonly collusionParamsV2?: CollusionParamsV2;
  /** Prior epochs of core ratings keyed by recordPseudonym. Used only by testnet.v2. */
  readonly rollingWindow?: readonly RollingCoreWindowEpoch[];
  readonly currentBallotDigest?: string;
  readonly sourceRegistry: CivicSourceRegistry;
  readonly revisionIndex: SourceRevisionAdmissionIndex;
  readonly verifiers: readonly GateVerifierEntry[];
  /** Track-record counters keyed by recordPseudonym, as they stood at the epoch boundary. */
  readonly trackRecords: ReadonlyMap<string, TrackRecordCounters>;
  /** Trusted-core membership sealed for this epoch (members are recordPseudonyms). */
  readonly coreMembership: TrustedCoreMembership;
  readonly ballots: readonly GateRevealedBallot[];
  readonly claims: readonly GateClaimContext[];
}>;

export type GateClaimMetrics = Readonly<{
  readonly coreModelMuQ32: bigint;
  readonly coreInterceptQ32: bigint | null;
  /** v2 absolute level `mu + b_c`; null when the core sample is too small. Absent on v1 metrics. */
  readonly coreLevelQ32?: bigint | null;
  readonly weightedSupportQ32: bigint;
  readonly supportingDispersionQ32: bigint;
  readonly opposingDispersionQ32: bigint;
  readonly coordinationFlagged: boolean;
  readonly distinctNullifiers: number;
}>;

export type GateClaimOutcome = Readonly<{
  readonly claimId: string;
  readonly target: 'CORROBORATED' | 'DISPUTED' | 'OPEN' | 'NEEDS_EVIDENCE';
  readonly metrics: GateClaimMetrics;
  readonly conditions: GateConditionResults;
  readonly result: Result<
    Readonly<{
      readonly claim: Claim;
      readonly gateDecision: GateDecision;
      readonly gateDecisionRecord: CivicGateDecisionRecordV1;
      readonly statusChangedEvent: ClaimStatusChangedPayloadV1;
    }>,
    TransitionRefusal
  >;
}>;

export type GateEpochOutcome = Readonly<{
  readonly coreModel: BridgingModel;
  readonly folded: FoldedBridgingModel;
  readonly clusters: readonly (readonly string[])[];
  readonly collusionRecordDigest: string;
  readonly cappedWeights: ReadonlyMap<string, bigint>;
  readonly corePseudonyms: readonly string[];
  readonly claims: readonly GateClaimOutcome[];
  /** Present on v2 epochs: digest of the rolling window sealed into the epoch root. */
  readonly rollingWindowDigest?: string;
}>;

// ───────────────────────────── Conditions ─────────────────────────────

export function evaluateC1(input: {
  readonly registry: CivicSourceRegistry;
  readonly sourceId: string;
  readonly citedSnapshotIds: readonly string[];
  readonly revisionIndex: SourceRevisionAdmissionIndex;
}): boolean {
  if (!input.registry.byId.has(input.sourceId) || input.citedSnapshotIds.length === 0) {
    return false;
  }
  const admitted = input.revisionIndex.admittedRevisionDigestsBySource.get(input.sourceId);
  if (!admitted || admitted.size === 0) {
    return false;
  }
  return input.citedSnapshotIds.every((snapshotId) => {
    const revision = input.revisionIndex.revisionDigestBySnapshotId.get(snapshotId);
    return revision !== undefined && admitted.has(revision);
  });
}

export function evaluateC5(
  context: GateClaimContext,
  nowUtc: string,
  params: Pick<SkyreyVerificationParameterSetV1, 'challengeWindowDays'>,
): boolean {
  if (context.successfulChallenge) {
    return false;
  }
  const opened = Date.parse(context.challengeWindowOpenedAtUtc);
  const now = Date.parse(nowUtc);
  if (Number.isNaN(opened) || Number.isNaN(now)) {
    throw new TypeError('invalid UTC instants for challenge window');
  }
  return now - opened >= params.challengeWindowDays * 86_400_000;
}

function dispersion(a: bigint, b: bigint): bigint {
  return a + b > 0n ? qdiv(a < b ? a : b, a + b) : 0n;
}

/** Bridged support for one claim, on capped weights and folded viewpoints. */
export function computeClaimMetrics(input: Readonly<{
  readonly claimId: string;
  readonly ratings: readonly BridgingRating[];
  readonly nullifiers: readonly string[];
  readonly coreModel: BridgingModel;
  readonly folded: BridgingModel;
  readonly corePsi: ReadonlySet<string>;
  readonly cappedWeights: ReadonlyMap<string, bigint>;
  readonly coordinationFlagged: boolean;
  readonly minCoreRatings: number;
  /** When set, folded f_v inside (−phiMin, +phiMin) counts toward neither dispersion side. */
  readonly phiMinQ32?: bigint;
  readonly includeCoreLevel?: boolean;
}>): GateClaimMetrics {
  const rows = input.ratings.filter((r) => r.claimId === input.claimId);
  let wsum = 0n;
  let wsup = 0n;
  let sPlus = 0n;
  let sMinus = 0n;
  let oPlus = 0n;
  let oMinus = 0n;
  const phiMin = input.phiMinQ32;
  for (const r of rows) {
    const w = input.cappedWeights.get(r.voter) ?? 0n;
    wsum += w;
    wsup += qmul(w, r.r);
    const fV = input.folded.fV.get(r.voter) ?? 0n;
    let side: 'plus' | 'minus' | 'dead' = 'dead';
    if (phiMin === undefined) {
      side = fV >= 0n ? 'plus' : 'minus';
    } else if (fV >= phiMin) {
      side = 'plus';
    } else if (fV <= -phiMin) {
      side = 'minus';
    }
    if (side === 'dead') {
      continue;
    }
    if (r.r >= ONE / 2n) {
      if (side === 'plus') sPlus += w;
      else sMinus += w;
    } else if (side === 'plus') {
      oPlus += w;
    } else {
      oMinus += w;
    }
  }
  const coreCount = countCoreRatings(input.ratings, input.corePsi, input.claimId);
  const intercept = claimIntercept(input.coreModel, input.claimId, coreCount, input.minCoreRatings);
  const metrics: {
    coreModelMuQ32: bigint;
    coreInterceptQ32: bigint | null;
    coreLevelQ32?: bigint | null;
    weightedSupportQ32: bigint;
    supportingDispersionQ32: bigint;
    opposingDispersionQ32: bigint;
    coordinationFlagged: boolean;
    distinctNullifiers: number;
  } = {
    coreModelMuQ32: input.coreModel.mu,
    coreInterceptQ32: intercept,
    weightedSupportQ32: wsum > 0n ? qdiv(wsup, wsum) : 0n,
    supportingDispersionQ32: dispersion(sPlus, sMinus),
    opposingDispersionQ32: dispersion(oPlus, oMinus),
    coordinationFlagged: input.coordinationFlagged,
    distinctNullifiers: new Set(input.nullifiers).size,
  };
  if (input.includeCoreLevel) {
    metrics.coreLevelQ32 = intercept === null ? null : input.coreModel.mu + intercept;
  }
  return Object.freeze(metrics);
}

function c4ClaimIntercept(m: GateClaimMetrics, params: SkyreyVerificationParameterSetV1): bigint | null {
  if (m.coreInterceptQ32 === null) {
    return null;
  }
  return params.c4InterceptUsesMuPlusClaimIntercept ? m.coreModelMuQ32 + m.coreInterceptQ32 : m.coreInterceptQ32;
}

export function evaluateC4Corroboration(m: GateClaimMetrics, params: SkyreyVerificationParameterSetV1): boolean {
  const intercept = c4ClaimIntercept(m, params);
  return (
    !m.coordinationFlagged &&
    intercept !== null &&
    intercept >= params.betaPlusQ32 &&
    m.weightedSupportQ32 >= params.thetaQ32 &&
    m.supportingDispersionQ32 >= params.deltaQ32
  );
}

export function evaluateC4Disputed(m: GateClaimMetrics, params: SkyreyVerificationParameterSetV1): boolean {
  const intercept = c4ClaimIntercept(m, params);
  return (
    !m.coordinationFlagged &&
    intercept !== null &&
    intercept <= -params.betaPlusQ32 &&
    m.weightedSupportQ32 <= ONE - params.thetaQ32 &&
    m.opposingDispersionQ32 >= params.deltaQ32
  );
}

export function evaluateC4CorroborationV2(m: GateClaimMetrics, params: SkyreyVerificationParameterSetV2): boolean {
  const level = m.coreLevelQ32 ?? (m.coreInterceptQ32 === null ? null : m.coreInterceptQ32);
  return (
    !m.coordinationFlagged &&
    level !== null &&
    level !== undefined &&
    level >= params.lambdaPlusQ32 &&
    m.weightedSupportQ32 >= params.thetaQ32 &&
    m.supportingDispersionQ32 >= params.deltaQ32
  );
}

export function evaluateC4DisputedV2(m: GateClaimMetrics, params: SkyreyVerificationParameterSetV2): boolean {
  const level = m.coreLevelQ32 ?? (m.coreInterceptQ32 === null ? null : m.coreInterceptQ32);
  return (
    !m.coordinationFlagged &&
    level !== null &&
    level !== undefined &&
    level <= params.lambdaMinusQ32 &&
    m.weightedSupportQ32 <= ONE - params.thetaQ32 &&
    m.opposingDispersionQ32 >= params.deltaQ32
  );
}

export function decideGateTarget(c: Readonly<{
  c1: boolean;
  c2: boolean;
  c3: boolean;
  c5: boolean;
  c6: boolean;
  corroborationC4: boolean;
  disputedC4: boolean;
}>): GateClaimOutcome['target'] {
  if (!c.c1) {
    return 'NEEDS_EVIDENCE';
  }
  const base = c.c2 && c.c3 && c.c5 && c.c6;
  if (base && c.corroborationC4) return 'CORROBORATED';
  if (base && c.disputedC4) return 'DISPUTED';
  return 'OPEN';
}

// ───────────────────────────── Epoch runtime ─────────────────────────────

function remapWeightsToPsi(
  byRecord: ReadonlyMap<string, bigint>,
  recordByPsi: ReadonlyMap<string, string>,
): Map<string, bigint> {
  const out = new Map<string, bigint>();
  for (const [psi, record] of recordByPsi) {
    out.set(psi, byRecord.get(record) ?? 0n);
  }
  return out;
}

function remapClustersToPsi(
  clusters: readonly (readonly string[])[],
  psiByRecord: ReadonlyMap<string, string>,
): readonly (readonly string[])[] {
  return Object.freeze(
    clusters.map((cluster) =>
      Object.freeze(
        cluster
          .map((record) => psiByRecord.get(record))
          .filter((psi): psi is string => psi !== undefined)
          .sort(compareCodeUnits),
      ),
    ),
  );
}

/** Run the gate for every claim under verification in one epoch. */
export function runVerificationEpochGate(input: GateEpochInput): GateEpochOutcome {
  if (isVerificationParamsV2(input.params)) {
    return runVerificationEpochGateV2(input, input.params);
  }
  return runVerificationEpochGateV1(input, input.params);
}

function runVerificationEpochGateV1(input: GateEpochInput, params: SkyreyVerificationParameterSetV1): GateEpochOutcome {
  const bridgingParams = input.bridgingParams ?? DEFAULT_BRIDGING_PARAMS;
  const coreParams = input.trustedCoreParams ?? DEFAULT_TRUSTED_CORE_PARAMS;
  const collusionParams = Object.freeze({
    ...(input.collusionParams ?? DEFAULT_COLLUSION_PARAMS),
    gamma: params.gammaQ32,
    iota: params.iotaQ32,
  });

  const verifierByPsi = new Map(input.verifiers.map((v) => [v.epochPseudonym, v] as const));
  const revealed = input.ballots.filter((b) => b.revealState === 'REVEALED' && verifierByPsi.has(b.epochPseudonym));
  const ratings: BridgingRating[] = revealed.map((b) => ({ voter: b.epochPseudonym, claimId: b.claimId, r: b.rating }));

  const weights = new Map<string, bigint>();
  const issuers = new Map<string, string>();
  for (const v of [...input.verifiers].sort((a, b) => compareCodeUnits(a.epochPseudonym, b.epochPseudonym))) {
    const counters = input.trackRecords.get(v.recordPseudonym) ?? { correct: 0n, total: 0n };
    weights.set(v.epochPseudonym, wilsonLower(counters.correct, counters.total));
    issuers.set(v.epochPseudonym, v.issuerId);
  }
  const coreRecords = new Set(input.coreMembership.members);
  const corePsi = new Set(input.verifiers.filter((v) => coreRecords.has(v.recordPseudonym)).map((v) => v.epochPseudonym));

  const coreModel = fitCoreBridging(ratings, corePsi, input.beaconSeed, weights, bridgingParams);
  const folded = foldBridgingModel(
    coreModel,
    ratings,
    corePsi,
    bridgingParams.epochs,
    bridgingParams.lr,
    bridgingParams.regIntercept,
    bridgingParams.regFactor,
  );
  const merged = mergedFoldedModel(folded);
  const collusion = detectCollusionAndCapInfluence({
    model: merged,
    ratings,
    stakeByVoter: weights,
    issuerByVoter: issuers,
    params: collusionParams,
  });

  const claims: GateClaimOutcome[] = [];
  for (const context of [...input.claims].sort((a, b) => compareCodeUnits(a.claim.claimId, b.claim.claimId))) {
    const claimIdValue = context.claim.claimId as string;
    const metrics = computeClaimMetrics({
      claimId: claimIdValue,
      ratings,
      nullifiers: revealed.filter((b) => b.claimId === claimIdValue).map((b) => b.nullifier),
      coreModel,
      folded: merged,
      corePsi,
      cappedWeights: collusion.cappedWeights,
      coordinationFlagged: collusion.coordinationFlags.get(claimIdValue) === true,
      minCoreRatings: coreParams.minCoreRatings,
    });
    const c1 = evaluateC1({
      registry: input.sourceRegistry,
      sourceId: context.sourceId,
      citedSnapshotIds: context.citedSnapshotIds,
      revisionIndex: input.revisionIndex,
    });
    const c2 = isCipSubjectKind(context.subjectKind);
    const c3 = metrics.distinctNullifiers >= params.quorum;
    const c5 = evaluateC5(context, input.nowUtc, params);
    const c6 = workPackagePassesI3([...context.workPackageRecords, ...revealed.filter((b) => b.claimId === claimIdValue)]);
    const corroborationC4 = evaluateC4Corroboration(metrics, params);
    const disputedC4 = evaluateC4Disputed(metrics, params);
    const target = decideGateTarget({ c1, c2, c3, c5, c6, corroborationC4, disputedC4 });
    const conditions: GateConditionResults = Object.freeze({
      C1: c1,
      C2: c2,
      C3: c3,
      C4: target === 'CORROBORATED' ? corroborationC4 : target === 'DISPUTED' ? disputedC4 : corroborationC4,
      C5: c5,
      C6: c6,
    });
    claims.push(
      Object.freeze({
        claimId: claimIdValue,
        target,
        metrics,
        conditions,
        result: sealClaimDecision(input, context.claim, target, conditions, folded.digest),
      }),
    );
  }

  return Object.freeze({
    coreModel,
    folded,
    clusters: collusion.clusters,
    collusionRecordDigest: collusion.recordDigest,
    cappedWeights: collusion.cappedWeights,
    corePseudonyms: Object.freeze([...corePsi].sort(compareCodeUnits)),
    claims: Object.freeze(claims),
  });
}

function runVerificationEpochGateV2(input: GateEpochInput, params: SkyreyVerificationParameterSetV2): GateEpochOutcome {
  const bridgingParams = input.bridgingParams ?? DEFAULT_BRIDGING_PARAMS_V2;
  const coreParams = input.trustedCoreParams ?? DEFAULT_TRUSTED_CORE_PARAMS_V2;
  const collusionParams: CollusionParamsV2 = Object.freeze({
    minShared: input.collusionParamsV2?.minShared ?? params.collusionMinShared,
    z: input.collusionParamsV2?.z ?? params.collusionZQ32,
    surpriseEps: input.collusionParamsV2?.surpriseEps ?? params.surpriseEpsQ32,
    minCoSurprise: input.collusionParamsV2?.minCoSurprise ?? params.collusionMinCoSurprise,
    gamma: params.gammaQ32,
    iota: params.iotaQ32,
    sMax: input.collusionParamsV2?.sMax ?? ONE,
  });

  const verifierByPsi = new Map(input.verifiers.map((v) => [v.epochPseudonym, v] as const));
  const recordByPsi = new Map(input.verifiers.map((v) => [v.epochPseudonym, v.recordPseudonym] as const));
  const psiByRecord = new Map(input.verifiers.map((v) => [v.recordPseudonym, v.epochPseudonym] as const));
  const revealed = input.ballots.filter((b) => b.revealState === 'REVEALED' && verifierByPsi.has(b.epochPseudonym));
  const ratingsRecord: BridgingRating[] = revealed.map((b) => ({
    voter: recordByPsi.get(b.epochPseudonym)!,
    claimId: b.claimId,
    r: b.rating,
  }));

  const weightsRecord = new Map<string, bigint>();
  const issuersRecord = new Map<string, string>();
  for (const v of [...input.verifiers].sort((a, b) => compareCodeUnits(a.recordPseudonym, b.recordPseudonym))) {
    const counters = input.trackRecords.get(v.recordPseudonym) ?? { correct: 0n, total: 0n };
    weightsRecord.set(v.recordPseudonym, wilsonLower(counters.correct, counters.total));
    issuersRecord.set(v.recordPseudonym, v.issuerId);
  }
  const coreRecords = new Set(input.coreMembership.members);
  const window = input.rollingWindow ?? [];
  const fitRatings = rollingCoreRatings({
    currentRatings: ratingsRecord,
    coreRecordPseudonyms: coreRecords,
    window,
    windowEpochs: params.rollingWindowEpochs,
  });
  const coreModel = fitCoreBridging(fitRatings, coreRecords, input.beaconSeed, weightsRecord, bridgingParams);
  const folded = foldBridgingModel(
    coreModel,
    ratingsRecord,
    coreRecords,
    bridgingParams.epochs,
    bridgingParams.lr,
    bridgingParams.regIntercept,
    bridgingParams.regFactor,
  );
  const merged = mergedFoldedModel(folded);
  const collusion = detectCollusionAndCapInfluenceV2({
    model: merged,
    ratings: ratingsRecord,
    stakeByVoter: weightsRecord,
    issuerByVoter: issuersRecord,
    params: collusionParams,
  });
  const cappedPsi = remapWeightsToPsi(collusion.cappedWeights, recordByPsi);
  const windowDigest = rollingWindowDigest(window.slice(-params.rollingWindowEpochs), input.currentBallotDigest ?? '');

  const claims: GateClaimOutcome[] = [];
  for (const context of [...input.claims].sort((a, b) => compareCodeUnits(a.claim.claimId, b.claim.claimId))) {
    const claimIdValue = context.claim.claimId as string;
    const metrics = computeClaimMetrics({
      claimId: claimIdValue,
      ratings: ratingsRecord,
      nullifiers: revealed.filter((b) => b.claimId === claimIdValue).map((b) => b.nullifier),
      coreModel,
      folded: merged,
      corePsi: coreRecords,
      cappedWeights: collusion.cappedWeights,
      coordinationFlagged: collusion.coordinationFlags.get(claimIdValue) === true,
      minCoreRatings: coreParams.minCoreRatings,
      phiMinQ32: params.phiMinQ32,
      includeCoreLevel: true,
    });
    const c1 = evaluateC1({
      registry: input.sourceRegistry,
      sourceId: context.sourceId,
      citedSnapshotIds: context.citedSnapshotIds,
      revisionIndex: input.revisionIndex,
    });
    const c2 = isCipSubjectKind(context.subjectKind);
    const c3 = metrics.distinctNullifiers >= params.quorum;
    const c5 = evaluateC5(context, input.nowUtc, params);
    const c6 = workPackagePassesI3([...context.workPackageRecords, ...revealed.filter((b) => b.claimId === claimIdValue)]);
    const corroborationC4 = evaluateC4CorroborationV2(metrics, params);
    const disputedC4 = evaluateC4DisputedV2(metrics, params);
    const target = decideGateTarget({ c1, c2, c3, c5, c6, corroborationC4, disputedC4 });
    const conditions: GateConditionResults = Object.freeze({
      C1: c1,
      C2: c2,
      C3: c3,
      C4: target === 'CORROBORATED' ? corroborationC4 : target === 'DISPUTED' ? disputedC4 : corroborationC4,
      C5: c5,
      C6: c6,
    });
    claims.push(
      Object.freeze({
        claimId: claimIdValue,
        target,
        metrics,
        conditions,
        result: sealClaimDecision(input, context.claim, target, conditions, folded.digest),
      }),
    );
  }

  return Object.freeze({
    coreModel,
    folded,
    clusters: remapClustersToPsi(collusion.clusters, psiByRecord),
    collusionRecordDigest: collusion.recordDigest,
    cappedWeights: cappedPsi,
    corePseudonyms: Object.freeze(
      [...coreRecords]
        .map((record) => psiByRecord.get(record))
        .filter((psi): psi is string => psi !== undefined)
        .sort(compareCodeUnits),
    ),
    claims: Object.freeze(claims),
    rollingWindowDigest: windowDigest,
  });
}

function sealClaimDecision(
  input: GateEpochInput,
  claim: Claim,
  target: ClaimStatus,
  conditions: GateConditionResults,
  foldedDigest: string,
): GateClaimOutcome['result'] {
  const from = claim.status;
  if (from !== 'UNDER_VERIFICATION' && from !== 'CHALLENGED') {
    return {
      ok: false,
      error: { code: 'ILLEGAL_TRANSITION', message: `gate runtime requires UNDER_VERIFICATION or CHALLENGED, got ${from}` },
    };
  }
  if (target === from) {
    return { ok: false, error: { code: 'ILLEGAL_TRANSITION', message: `claim stays ${from}` } };
  }
  const gateDecision = issueGateDecision({
    claimId: claim.claimId,
    from,
    to: target,
    conditions,
    bridgingModelDigest: foldedDigest,
    epochReference: input.epochReference,
    parameterSetVersion: input.params.parameterSetVersion,
  });
  const transitioned = applyTransition(
    claim as Claim & { readonly status: 'UNDER_VERIFICATION' | 'CHALLENGED' },
    target,
    gateDecision,
    asUtcInstant(input.nowUtc),
  );
  if (!transitioned.ok) {
    return transitioned;
  }
  const gateDecisionRecord: CivicGateDecisionRecordV1 = Object.freeze({
    schemaVersion: 'cip.gate_decision.v1',
    claimId: claim.claimId as string,
    decisionId: gateDecisionRef(gateDecision),
    inputsDigest: foldedDigest,
    bridgingModelDigest: foldedDigest,
    parameterVersion: input.params.parameterSetVersion,
    criteria: Object.freeze({
      c1: conditions.C1,
      c2: conditions.C2,
      c3: conditions.C3,
      c4: conditions.C4,
      c5: conditions.C5,
      c6: conditions.C6,
    }),
  });
  const statusChangedEvent: ClaimStatusChangedPayloadV1 = Object.freeze({
    claimId: claim.claimId as string,
    fromStatus: from,
    toStatus: target,
    gateDecisionDigest: digestGateDecision(gateDecisionRecord),
    changedAtUtc: asUtcInstant(input.nowUtc),
    legalReviewState: 'RESEARCH_REQUIRED',
  });
  return {
    ok: true,
    value: Object.freeze({ claim: transitioned.value, gateDecision, gateDecisionRecord, statusChangedEvent }),
  };
}
