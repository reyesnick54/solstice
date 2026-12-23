import type { ClaimId, ClaimStatus } from '../status/status.ts';
import {
  decideGateBridgingOutcome,
  type GateBridgingBallot,
  type GateBridgingOutcome,
} from '../verification/gate-bridging.ts';
import {
  applyGateCollusionCap,
  cappedInfluence,
  stakeFromTrackRecord,
  type VerifierTrackRecord,
} from '../verification/gate-influence.ts';
import type { SkyreyVerificationParameterSetV1 } from '../verification/params.ts';
import { ONE } from '../verification/fixed.ts';
import type { GateChallengeState, GateSourceAdmission, GateSubjectContext, RevealedBallot } from '../verification/types.ts';
import { issueGateDecision, type GateConditionResults, type GateDecision } from './decision.ts';

export type EvaluateGateInput = Readonly<{
  readonly claimId: ClaimId;
  readonly from: 'UNDER_VERIFICATION' | 'CHALLENGED';
  readonly params: SkyreyVerificationParameterSetV1;
  readonly epochReference: string;
  readonly source: GateSourceAdmission;
  readonly subject: GateSubjectContext;
  readonly ballots: readonly RevealedBallot[];
  readonly trackRecords: Readonly<Record<string, VerifierTrackRecord>>;
  readonly challenge: GateChallengeState;
}>;

export type GateEvaluationRefusal = Readonly<{
  readonly code: 'QUORUM_NOT_MET' | 'CHALLENGE_PENDING' | 'CHALLENGE_WINDOW_OPEN';
  readonly message: string;
}>;

function uniqueNullifiers(ballots: readonly RevealedBallot[]): number {
  const set = new Set<string>();
  for (const ballot of ballots) {
    if (ballot.revealState === 'REVEALED') {
      set.add(ballot.nullifier);
    }
  }
  return set.size;
}

function buildBridgingBallots(
  params: SkyreyVerificationParameterSetV1,
  ballots: readonly RevealedBallot[],
  trackRecords: Readonly<Record<string, VerifierTrackRecord>>,
): readonly GateBridgingBallot[] {
  const influenceInputs = ballots
    .filter((b) => b.revealState === 'REVEALED')
    .map((ballot) => {
      const record = trackRecords[ballot.epochPseudonym];
      const stake = record ? stakeFromTrackRecord(record) : cappedInfluence(0n);
      return {
        epochPseudonym: ballot.epochPseudonym,
        stakeQ32: cappedInfluence(stake),
        surpriseQ32: 0n,
        probabilityQ32: ballot.probabilityQ32,
        trustedCoreEligible: record?.trustedCoreEligible ?? false,
      };
    });
  const capped = applyGateCollusionCap(params, influenceInputs);
  return influenceInputs.map((row, index) =>
    Object.freeze({
      probabilityQ32: row.probabilityQ32,
      influenceQ32: capped[index] ?? 0n,
      trustedCoreEligible: row.trustedCoreEligible,
    }),
  );
}

function evaluateC4(
  target: GateBridgingOutcome,
  bridgingOutcome: GateBridgingOutcome,
  params: SkyreyVerificationParameterSetV1,
  bridgedSignalQ32: bigint,
): boolean {
  if (bridgingOutcome !== target) {
    return false;
  }
  if (target === 'CORROBORATED') {
    return bridgedSignalQ32 >= params.thetaQ32;
  }
  if (target === 'DISPUTED') {
    return bridgedSignalQ32 <= ONE - params.thetaQ32;
  }
  // OPEN / NEEDS_EVIDENCE — C4 is corroboration threshold only (ADR-0053 §C4).
  return false;
}

function conditionsFor(
  input: EvaluateGateInput,
  target: ClaimStatus,
  bridgingOutcome: GateBridgingOutcome,
  bridgedSignalQ32: bigint,
): GateConditionResults {
  const quorumMet = uniqueNullifiers(input.ballots) >= input.params.quorum;
  return Object.freeze({
    C1: input.source.admitted,
    C2: ['PUBLIC_AUTHORITY', 'INSTITUTION', 'JURISDICTION'].includes(input.subject.subjectKind),
    C3: quorumMet,
    C4: evaluateC4(target as GateBridgingOutcome, bridgingOutcome, input.params, bridgedSignalQ32),
    C5: input.challenge.challengeWindowElapsed && !input.challenge.pendingChallenge,
    C6: input.subject.privacyBundleOk,
  });
}

export function evaluateVerificationGate(
  input: EvaluateGateInput,
): { readonly ok: true; readonly decision: GateDecision } | { readonly ok: false; readonly refusal: GateEvaluationRefusal } {
  if (input.challenge.pendingChallenge) {
    return {
      ok: false,
      refusal: Object.freeze({
        code: 'CHALLENGE_PENDING',
        message: 'claim has pending challenge; gate waits for resolution',
      }),
    };
  }
  if (!input.challenge.challengeWindowElapsed) {
    return {
      ok: false,
      refusal: Object.freeze({
        code: 'CHALLENGE_WINDOW_OPEN',
        message: 'challenge window has not elapsed',
      }),
    };
  }
  if (uniqueNullifiers(input.ballots) < input.params.quorum) {
    return {
      ok: false,
      refusal: Object.freeze({ code: 'QUORUM_NOT_MET', message: 'ballot quorum not met after nullifier dedup' }),
    };
  }
  const bridgingBallots = buildBridgingBallots(input.params, input.ballots, input.trackRecords);
  const { result, outcome } = decideGateBridgingOutcome(input.params, bridgingBallots);
  const to = outcome satisfies ClaimStatus;
  const conditions = conditionsFor(input, to, outcome, result.bridgedSignalQ32);
  const decision = issueGateDecision({
    claimId: input.claimId,
    from: input.from,
    to,
    conditions,
    bridgingModelDigest: result.bridgingModelDigest,
    epochReference: input.epochReference,
    parameterSetVersion: input.params.parameterSetVersion,
  });
  return { ok: true, decision };
}