import { civicRecordDigest } from '../codec/hash.ts';
import { ONE, qdiv, qmul } from './fixed.ts';
import { BRIDGING_MODEL_ID } from './params.ts';
import type { PobvParameterSet } from './params.ts';
import { inTrustedCore, type TrackRecordState } from './track-record.ts';
import type { BridgingOutcome, RevealedBallot, SimClaimSpec, ViewpointCampId } from './types.ts';
import { wilsonLowerBoundQ32 } from './wilson.ts';

export function bridgingModelDigest(parameterSetVersion: string): string {
  return civicRecordDigest('sunrey/civic/gate_decision/v1', {
    bridgingModelId: BRIDGING_MODEL_ID,
    parameterSetVersion,
  });
}

type InfluenceRow = {
  readonly camp: ViewpointCampId;
  readonly weightQ32: bigint;
  readonly ratingQ32: bigint;
  readonly inCore: boolean;
  readonly corroborateVote: boolean;
};

export function bridgeClaim(input: {
  readonly claim: SimClaimSpec;
  readonly ballots: readonly RevealedBallot[];
  readonly verifierCampByPseudonym: ReadonlyMap<string, ViewpointCampId>;
  readonly influenceQ32ByPseudonym: ReadonlyMap<string, bigint>;
  readonly trackByPseudonym: ReadonlyMap<string, TrackRecordState>;
  readonly params: PobvParameterSet;
}): BridgingOutcome {
  const rows: InfluenceRow[] = [];
  for (const ballot of input.ballots) {
    const camp = input.verifierCampByPseudonym.get(ballot.pseudonym);
    const weight = input.influenceQ32ByPseudonym.get(ballot.pseudonym);
    const track = input.trackByPseudonym.get(ballot.pseudonym);
    if (!camp || weight === undefined || !track) {
      continue;
    }
    const corroborateVote = ballot.ratingQ32 >= input.params.theta;
    rows.push({
      camp,
      weightQ32: weight,
      ratingQ32: ballot.ratingQ32,
      inCore: inTrustedCore(track, input.params.coreMinEpochs, input.params.coreEntryGoldAccuracy),
      corroborateVote,
    });
  }

  const validBallotCount = rows.length;
  const quorumMet = validBallotCount >= input.params.quorum;

  const camps = [...new Set(rows.map((r) => r.camp))].sort();
  const campMeans = new Map<ViewpointCampId, bigint>();
  for (const camp of camps) {
    let weighted = 0n;
    let totalW = 0n;
    for (const row of rows) {
      if (row.camp !== camp) {
        continue;
      }
      weighted += qmul(row.weightQ32, row.ratingQ32);
      totalW += row.weightQ32;
    }
    campMeans.set(camp, totalW > 0n ? qdiv(weighted, totalW) : 0n);
  }

  let bridgedScoreQ32 = 0n;
  if (camps.length === 1) {
    bridgedScoreQ32 = campMeans.get(camps[0]!) ?? 0n;
  } else if (camps.length >= 2) {
    const campA = camps[0]!;
    const campB = camps[1]!;
    const muA = campMeans.get(campA) ?? 0n;
    const muB = campMeans.get(campB) ?? 0n;
    const bridgeAB = qaddWeighted(input.params.betaPlus, muA, muB);
    const bridgeBA = qaddWeighted(input.params.betaPlus, muB, muA);
    bridgedScoreQ32 = qdiv(bridgeAB + bridgeBA, 2n);
  }

  let coreSuccess = 0n;
  let coreTotal = 0n;
  for (const row of rows) {
    if (!row.inCore) {
      continue;
    }
    coreTotal += 1n;
    if (row.corroborateVote) {
      coreSuccess += 1n;
    }
  }
  const wilsonLowerQ32 = wilsonLowerBoundQ32(coreSuccess, coreTotal);

  let proposedStatus: BridgingOutcome['proposedStatus'] = 'OPEN';
  const half = qdiv(ONE, 2n);
  if (quorumMet && bridgedScoreQ32 >= input.params.theta && wilsonLowerQ32 >= input.params.trustedCoreThreshold) {
    proposedStatus = 'CORROBORATED';
  } else if (quorumMet && bridgedScoreQ32 <= ONE - input.params.theta) {
    proposedStatus = 'DISPUTED';
  } else if (quorumMet && bridgedScoreQ32 >= half - input.params.delta && bridgedScoreQ32 <= half + input.params.delta) {
    proposedStatus = 'ABSTAINED';
  }

  return Object.freeze({
    claimId: input.claim.claimId,
    bridgedScoreQ32,
    quorumMet,
    wilsonLowerQ32,
    validBallotCount,
    proposedStatus,
  });
}

function qaddWeighted(betaPlus: bigint, ownMean: bigint, otherMean: bigint): bigint {
  const beta = betaPlus;
  const oneMinus = ONE - beta;
  return qmul(beta, ownMean) + qmul(oneMinus, otherMean);
}

export function evaluateGateConditions(input: {
  readonly claim: SimClaimSpec;
  readonly bridging: BridgingOutcome;
  readonly params: PobvParameterSet;
}): {
  readonly C1: boolean;
  readonly C2: boolean;
  readonly C3: boolean;
  readonly C4: boolean;
  readonly C5: boolean;
  readonly C6: boolean;
} {
  const subjectOk =
    input.claim.subjectKind === 'PUBLIC_AUTHORITY' ||
    input.claim.subjectKind === 'INSTITUTION' ||
    input.claim.subjectKind === 'JURISDICTION';
  const bridgedMeetsTheta = input.bridging.bridgedScoreQ32 >= input.params.theta;
  const wilsonOk = input.bridging.wilsonLowerQ32 >= input.params.trustedCoreThreshold;
  return Object.freeze({
    C1: input.claim.sourceAdmitted,
    C2: subjectOk,
    C3: input.bridging.quorumMet,
    C4: bridgedMeetsTheta && wilsonOk,
    C5: input.claim.challengeWindowElapsed,
    C6: true,
  });
}