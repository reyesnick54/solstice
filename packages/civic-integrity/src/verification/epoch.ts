import { ONE } from './fixed.ts';
import { epochBeaconRng, type DetRng } from './det-rng.ts';
import { assignVerifiersToClaim } from './assignment.ts';
import {
  commitBallot,
  dedupeNullifiers,
  partisanDisputeRating,
  partisanFalseCorroborationRating,
  revealBallot,
  voteRatingForTruth,
} from './ballot.ts';
import { bridgeClaim } from './bridging.ts';
import { applyCollusionCaps } from './collusion.ts';
import { evaluatePobvGate } from '../gate/pobv.ts';
import type { PobvParameterSet } from './params.ts';
import {
  accumulateDeltaR,
  buildSettlementContributions,
  workMinorFromBallot,
} from './settlement.ts';
import {
  bumpEpoch,
  createTrackRecordState,
  inTrustedCore,
  recordGoldOutcome,
  trackRecordInfluenceQ32,
  type TrackRecordState,
} from './track-record.ts';
import type {
  CommittedBallot,
  RevealedBallot,
  SimClaimSpec,
  VerifierRecord,
} from './types.ts';

export type EpochRunConfig = {
  readonly epochId: string;
  readonly epochIndex: bigint;
  readonly scenarioSeed: string;
  readonly params: PobvParameterSet;
  readonly verifiers: readonly VerifierRecord[];
  readonly claims: readonly SimClaimSpec[];
  readonly goldClaims: readonly SimClaimSpec[];
  readonly ballotsPerClaim: number;
  readonly noiseScaleQ32: bigint;
  readonly burstCommitters?: readonly string[];
  readonly leakPartialTallies?: boolean;
};

export type EpochRunResult = {
  readonly epochId: string;
  readonly gateOutcomes: readonly ReturnType<typeof evaluatePobvGate>[];
  readonly settlementRows: readonly import('./types.ts').EpochSettlementRow[];
  readonly trackRecords: ReadonlyMap<string, TrackRecordState>;
  readonly revealedBallots: readonly RevealedBallot[];
};

export function runVerificationEpoch(
  config: EpochRunConfig,
  trackIn: ReadonlyMap<string, TrackRecordState>,
): EpochRunResult {
  const beacon = epochBeaconRng(config.epochId, config.scenarioSeed);
  const verifierCamp = new Map(config.verifiers.map((v) => [v.pseudonym, v.viewpointCamp] as const));
  const attackerSet = new Set(config.verifiers.filter((v) => v.isAttacker).map((v) => v.pseudonym));

  const track = new Map<string, TrackRecordState>();
  for (const [k, v] of trackIn) {
    track.set(k, bumpEpoch(v));
  }
  for (const verifier of config.verifiers) {
    if (!track.has(verifier.pseudonym)) {
      track.set(verifier.pseudonym, bumpEpoch(createTrackRecordState()));
    }
  }

  const baseInfluence = new Map<string, bigint>();
  for (const verifier of config.verifiers) {
    const state = track.get(verifier.pseudonym)!;
    baseInfluence.set(verifier.pseudonym, trackRecordInfluenceQ32(state));
  }

  const pool = config.verifiers.map((v) => v.pseudonym);
  const allClaims = [...config.claims, ...config.goldClaims];
  const committed: CommittedBallot[] = [];
  const revealed: RevealedBallot[] = [];
  let tickMs = 0n;

  for (const claim of allClaims.sort((a, b) => (a.claimId < b.claimId ? -1 : 1))) {
    const assignRng = epochBeaconRng(`${config.epochId}|assign`, `${config.scenarioSeed}|${claim.claimId}`);
    const assignees = assignVerifiersToClaim({
      claim,
      verifierPool: pool,
      ballotsPerClaim: config.ballotsPerClaim,
      rng: assignRng,
    });
    const voteRng = epochBeaconRng(`${config.epochId}|vote`, `${config.scenarioSeed}|${claim.claimId}`);

    for (const pseudonym of assignees) {
      const verifier = config.verifiers.find((v) => v.pseudonym === pseudonym);
      if (!verifier) {
        continue;
      }
      const isGold = config.goldClaims.some((g) => g.claimId === claim.claimId);
      let rating: bigint;
      if (isGold) {
        const noise = voteRng.smallQ(config.noiseScaleQ32);
        rating = voteRatingForTruth(claim.truthCorroborate, noise);
      } else if (verifier.isAttacker && claim.isTargetPartisan) {
        rating = attackerSet.has(pseudonym) ? partisanFalseCorroborationRating() : partisanDisputeRating();
      } else if (config.leakPartialTallies && !isGold) {
        rating = voteRatingForTruth(false, 0n);
      } else {
        const noise = voteRng.smallQ(config.noiseScaleQ32);
        rating = voteRatingForTruth(claim.truthCorroborate, noise);
      }

      const commitInstantMs =
        config.burstCommitters?.includes(pseudonym) === true ? tickMs : tickMs + 60_000n;
      if (config.burstCommitters?.includes(pseudonym) !== true) {
        tickMs = commitInstantMs;
      }
      const ballotRng = epochBeaconRng(`${config.epochId}|ballot`, `${config.scenarioSeed}|${pseudonym}|${claim.claimId}`);
      const commit = commitBallot({
        claimId: claim.claimId,
        pseudonym,
        ratingQ32: rating,
        rng: ballotRng,
        commitInstantMs,
      });
      committed.push(commit);
      revealed.push(revealBallot(commit));

      if (isGold) {
        const truth = claim.truthCorroborate ? ONE : 0n;
        const prev = track.get(pseudonym)!;
        track.set(pseudonym, recordGoldOutcome(prev, rating, truth));
      }
    }
  }

  const deduped = dedupeNullifiers(revealed);
  const issuerIdByPseudonym = new Map(config.verifiers.map((v) => [v.pseudonym, v.issuerId] as const));
  const { cappedInfluenceByPseudonym } = applyCollusionCaps({
    ballots: deduped,
    baseInfluenceQ32: baseInfluence,
    params: config.params,
    committedBallots: committed,
    issuerIdByPseudonym,
  });

  const gateOutcomes: ReturnType<typeof evaluatePobvGate>[] = [];
  const ledger = new Map<string, bigint>();

  for (const claim of config.claims) {
    const claimBallots = deduped.filter((b) => b.claimId === claim.claimId);
    const bridging = bridgeClaim({
      claim,
      ballots: claimBallots,
      verifierCampByPseudonym: verifierCamp,
      influenceQ32ByPseudonym: cappedInfluenceByPseudonym,
      trackByPseudonym: track,
      params: config.params,
    });
    const outcome = evaluatePobvGate({
      claim,
      claimStatus: 'UNDER_VERIFICATION',
      bridging,
      params: config.params,
      epochReference: config.epochId,
    });
    gateOutcomes.push(outcome);

    for (const ballot of claimBallots) {
      const influence = cappedInfluenceByPseudonym.get(ballot.pseudonym) ?? 0n;
      const epochPseudonym = `ver.epo.${config.epochId}.${ballot.pseudonym}`;
      const delta = workMinorFromBallot({
        influenceQ32: influence,
        baseBallotWorkMinor: config.params.baseBallotWorkMinor,
      });
      accumulateDeltaR(ledger, epochPseudonym, delta);
    }
  }

  for (const claim of config.goldClaims) {
    const claimBallots = deduped.filter((b) => b.claimId === claim.claimId);
    for (const ballot of claimBallots) {
      const influence = cappedInfluenceByPseudonym.get(ballot.pseudonym) ?? 0n;
      const epochPseudonym = `ver.epo.${config.epochId}.${ballot.pseudonym}`;
      const delta = workMinorFromBallot({
        influenceQ32: influence,
        baseBallotWorkMinor: config.params.goldBallotWorkMinor,
      });
      accumulateDeltaR(ledger, epochPseudonym, delta);
    }
  }

  return Object.freeze({
    epochId: config.epochId,
    gateOutcomes,
    settlementRows: buildSettlementContributions(ledger),
    trackRecords: track,
    revealedBallots: deduped,
  });
}

export function mergeEpochTracks(
  left: ReadonlyMap<string, TrackRecordState>,
  right: ReadonlyMap<string, TrackRecordState>,
): ReadonlyMap<string, TrackRecordState> {
  const out = new Map(left);
  for (const [k, v] of right) {
    out.set(k, v);
  }
  return out;
}

export function trustedCoreCount(track: ReadonlyMap<string, TrackRecordState>, params: PobvParameterSet): number {
  let count = 0;
  for (const state of track.values()) {
    if (inTrustedCore(state, params.coreMinEpochs, params.coreEntryGoldAccuracy)) {
      count += 1;
    }
  }
  return count;
}