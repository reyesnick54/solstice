import { asUtcInstant, type Result } from '@solstice/domain';

import { digestGateDecision, type CivicGateDecisionRecordV1 } from '../codec/records.ts';
import type { ClaimStatusChangedPayloadV1 } from '../events/types.ts';
import type { CivicSourceRegistry } from '../sources/registry.ts';
import {
  buildFoldedBridgingModel,
  computeBridgingMetrics,
  foldedBridgingModelDigest,
} from '../verification/bridging/model.ts';
import { coordinationFlagSet, detectCoordinationFlags, type SurpriseVectorV1 } from '../verification/collusion.ts';
import type { SkyreyPobvParameters } from '../verification/params.ts';
import { trustedCorePseudonyms } from '../verification/track-record.ts';
import type {
  ClaimVerificationContextV1,
  EpochPseudonym,
  RevealedBallotV1,
  VerifierTrackRecordV1,
} from '../verification/types.ts';
import { applyTransition, type TransitionRefusal } from '../status/transitions.ts';
import type { Claim } from '../status/status.ts';
import {
  buildConditionResults,
  decideGateTarget,
  evaluateC1,
  evaluateC2,
  evaluateC3,
  evaluateC4Corroboration,
  evaluateC4Disputed,
  evaluateC5,
  evaluateC6,
  type SourceRevisionAdmissionIndex,
} from './conditions.ts';
import { gateDecisionRef, issueGateDecision, type GateDecision } from './decision.ts';

export type GateRuntimeInput = Readonly<{
  readonly epochId: string;
  readonly epochReference: string;
  readonly params: SkyreyPobvParameters;
  readonly registry: CivicSourceRegistry;
  readonly revisionIndex: SourceRevisionAdmissionIndex;
  readonly nowUtc: string;
  readonly claim: Claim;
  readonly context: ClaimVerificationContextV1;
  readonly ballots: readonly RevealedBallotV1[];
  readonly trackRecords: readonly VerifierTrackRecordV1[];
  readonly surpriseVectors: readonly SurpriseVectorV1[];
  readonly workPackageRecords: readonly Record<string, unknown>[];
}>;

export type GateRuntimeOutcome = Readonly<{
  readonly claim: Claim;
  readonly gateDecision: GateDecision;
  readonly gateDecisionRecord: CivicGateDecisionRecordV1;
  readonly statusChangedEvent: ClaimStatusChangedPayloadV1;
  readonly bridgingModelDigest: string;
}>;

function distinctNullifierCount(ballots: readonly RevealedBallotV1[]): bigint {
  return BigInt(new Set(ballots.map((row) => row.nullifier)).size);
}

export function runVerificationGate(
  input: GateRuntimeInput,
): Result<GateRuntimeOutcome, TransitionRefusal> {
  if (input.claim.claimId !== input.context.claimId) {
    throw new Error('claim/context mismatch');
  }
  const from = input.claim.status;
  if (from !== 'UNDER_VERIFICATION' && from !== 'CHALLENGED') {
    return {
      ok: false,
      error: {
        code: 'ILLEGAL_TRANSITION',
        message: `gate runtime requires UNDER_VERIFICATION or CHALLENGED, got ${from}`,
      },
    };
  }

  const coordination = detectCoordinationFlags({
    epochId: input.epochId,
    vectors: input.surpriseVectors,
    params: input.params,
  });
  const flagged = coordinationFlagSet(coordination);
  const trustedCore = trustedCorePseudonyms(input.trackRecords, input.params);
  const metrics = computeBridgingMetrics({
    ballots: input.ballots,
    trackRecords: input.trackRecords,
    trustedCore,
    coordinationFlagged: flagged,
    params: input.params,
  });
  const folded = buildFoldedBridgingModel({
    claimId: input.context.claimId as string,
    epochId: input.epochId,
    params: input.params,
    metrics,
    ballots: input.ballots,
  });

  const c1 = evaluateC1({
    registry: input.registry,
    sourceId: input.context.sourceId,
    citedSnapshotIds: input.context.citedSnapshotIds,
    revisionIndex: input.revisionIndex,
  });
  const c2 = evaluateC2(input.context.subjectKind);
  const c3 = evaluateC3(distinctNullifierCount(input.ballots), input.params);
  const corroborationC4 = evaluateC4Corroboration(metrics, input.params);
  const disputedC4 = evaluateC4Disputed(metrics, input.params);
  const c5 = evaluateC5(input.context, input.nowUtc, input.params);
  const c6 = evaluateC6(input.workPackageRecords);

  const target = decideGateTarget({
    c1,
    c2,
    c3,
    c5,
    c6,
    corroborationC4,
    disputedC4,
  });

  const c4 = target === 'CORROBORATED' || target === 'DISPUTED';
  const conditions = buildConditionResults({ c1, c2, c3, c4, c5, c6 });

  const gateDecision = issueGateDecision({
    claimId: input.claim.claimId,
    from,
    to: target,
    conditions,
    bridgingModelDigest: foldedBridgingModelDigest(folded),
    epochReference: input.epochReference,
    parameterSetVersion: input.params.parameterSetVersion,
  });

  const recordedAt = asUtcInstant(input.nowUtc);
  const transitioned = applyTransition(
    input.claim as Claim & { readonly status: 'UNDER_VERIFICATION' | 'CHALLENGED' },
    target,
    gateDecision,
    recordedAt,
  );
  if (!transitioned.ok) {
    return transitioned;
  }

  const gateDecisionRecord: CivicGateDecisionRecordV1 = Object.freeze({
    schemaVersion: 'cip.gate_decision.v1',
    claimId: input.claim.claimId as string,
    decisionId: gateDecisionRef(gateDecision),
    inputsDigest: foldedBridgingModelDigest(folded),
    bridgingModelDigest: foldedBridgingModelDigest(folded),
    parameterVersion: input.params.parameterSetVersion,
    criteria: {
      c1,
      c2,
      c3,
      c4,
      c5,
      c6,
    },
  });

  const gateDecisionDigest = digestGateDecision(gateDecisionRecord);
  const statusChangedEvent: ClaimStatusChangedPayloadV1 = Object.freeze({
    claimId: input.claim.claimId as string,
    fromStatus: from,
    toStatus: target,
    gateDecisionDigest,
    changedAtUtc: input.nowUtc,
    legalReviewState: 'RESEARCH_REQUIRED',
  });

  return {
    ok: true,
    value: Object.freeze({
      claim: transitioned.value,
      gateDecision,
      gateDecisionRecord,
      statusChangedEvent,
      bridgingModelDigest: foldedBridgingModelDigest(folded),
    }),
  };
}