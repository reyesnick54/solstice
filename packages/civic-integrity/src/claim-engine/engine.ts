import { err, isOk, ok, type Result, type UtcInstant } from '@solstice/domain';

import { claimId, createProposedClaim, type Claim } from '../status/status.ts';
import { calibrateProposalConfidence } from './calibration.ts';
import { digestChallengeBond, type CivicChallengeBondV1, CIP_MIN_CHALLENGE_BOND_MINOR } from './challenge.ts';
import { CIP_FIXTURE_MODEL_RELEASE_ID, runFixtureModelScenario, type FixtureModelScenario } from './fixture-model.ts';
import { recordAbstention, recordSubjectRebuttal, submitForVerification } from './intake.ts';
import { CipModelKillSwitch } from './model-controls.ts';
import {
  digestClaimProposalBody,
  proposalEligibleForVerificationIntake,
  validateProposalBody,
  type CivicClaimProposalBodyV1,
} from './proposal.ts';
import { proposeCivicClaim, type CivicClaimProposal } from './propose.ts';
import { CipHumanReviewQueue } from './review-queue.ts';
import { sealRebuttalAnchor, type CivicRebuttalDraftV1 } from './rebuttal.ts';

export type ClaimEngineIntakeOutcome =
  | { readonly kind: 'PROPOSAL'; readonly proposal: CivicClaimProposal; readonly body: CivicClaimProposalBodyV1 }
  | { readonly kind: 'ABSTAINED'; readonly claim: Claim }
  | { readonly kind: 'VALUE_RECORDED'; readonly proposal: CivicClaimProposal; readonly body: CivicClaimProposalBodyV1 }
  | { readonly kind: 'HUMAN_REVIEW'; readonly claim: Claim; readonly taskId: string }
  | { readonly kind: 'REJECTED'; readonly reason: string }
  | { readonly kind: 'NO_OUTPUT'; readonly reason: string };

export class ClaimEngine {
  readonly modelControls = new CipModelKillSwitch();
  readonly reviewQueue = new CipHumanReviewQueue();

  constructor() {
    this.modelControls.register(CIP_FIXTURE_MODEL_RELEASE_ID, 'ACTIVE');
  }

  processFixtureScenario(input: {
    readonly scenario: FixtureModelScenario;
    readonly claimId: string;
    readonly subjectId: string;
    readonly subjectKind: CivicClaimProposalBodyV1['subjectKind'];
    readonly sourceId: string;
    readonly snapshotDigest: string;
    readonly recordedAt: UtcInstant;
  }): ClaimEngineIntakeOutcome {
    if (input.scenario === 'suspended') {
      this.modelControls.suspend(CIP_FIXTURE_MODEL_RELEASE_ID);
    }
    if (!this.modelControls.mayEmit(CIP_FIXTURE_MODEL_RELEASE_ID)) {
      return Object.freeze({ kind: 'NO_OUTPUT', reason: 'MODEL_SUSPENDED' });
    }
    const modelOut = runFixtureModelScenario({
      scenario: input.scenario,
      claimId: input.claimId,
      subjectId: input.subjectId,
      subjectKind: input.subjectKind,
      sourceId: input.sourceId,
      snapshotDigest: input.snapshotDigest,
    });
    if (modelOut.kind === 'none') {
      return Object.freeze({ kind: 'NO_OUTPUT', reason: modelOut.reason });
    }
    if (modelOut.kind === 'abstain') {
      const claim = createProposedClaim({
        claimId: claimId(input.claimId),
        recordedAt: input.recordedAt,
      }) as Claim & { readonly status: 'PROPOSED' };
      const abstained = recordAbstention(claim, input.recordedAt);
      if (!isOk(abstained)) {
        return Object.freeze({ kind: 'REJECTED', reason: abstained.error.message });
      }
      return Object.freeze({ kind: 'ABSTAINED', claim: abstained.value });
    }
    const body = modelOut.body;
    if (body.claimKind === 'VALUE') {
      const proposal = proposeCivicClaim({
        claimId: body.claimId,
        subjectId: body.subjectId,
        proposedAt: input.recordedAt,
        proposerRole: 'AI_ASSISTANT',
        contentHash: digestClaimProposalBody(body),
      });
      return Object.freeze({ kind: 'VALUE_RECORDED', proposal, body });
    }
    if (!proposalEligibleForVerificationIntake(body)) {
      return Object.freeze({ kind: 'REJECTED', reason: 'INELIGIBLE_PROPOSAL' });
    }
    try {
      validateProposalBody(body);
    } catch (error) {
      return Object.freeze({
        kind: 'REJECTED',
        reason: error instanceof Error ? error.message : 'INVALID_PROPOSAL',
      });
    }
    const calibration = calibrateProposalConfidence(body.confidenceQ32);
    const proposed = createProposedClaim({
      claimId: claimId(input.claimId),
      recordedAt: input.recordedAt,
    }) as Claim & { readonly status: 'PROPOSED' };
    if (calibration.decision === 'ABSTAIN') {
      const abstained = recordAbstention(proposed, input.recordedAt);
      if (!isOk(abstained)) {
        return Object.freeze({ kind: 'REJECTED', reason: abstained.error.message });
      }
      return Object.freeze({ kind: 'ABSTAINED', claim: abstained.value });
    }
    if (calibration.decision === 'HUMAN_REVIEW') {
      const taskId = `review.${input.claimId}`;
      this.reviewQueue.enqueue(
        Object.freeze({
          taskId,
          claimId: input.claimId,
          reason: 'BORDERLINE_CONFIDENCE',
          enqueuedAt: input.recordedAt,
          modelReleaseId: body.modelReleaseId,
        }),
      );
      return Object.freeze({ kind: 'HUMAN_REVIEW', claim: proposed, taskId });
    }
    const submitted = submitForVerification(proposed, input.recordedAt);
    if (!isOk(submitted)) {
      return Object.freeze({ kind: 'REJECTED', reason: submitted.error.message });
    }
    const proposal = proposeCivicClaim({
      claimId: body.claimId,
      subjectId: body.subjectId,
      proposedAt: input.recordedAt,
      proposerRole: 'AI_ASSISTANT',
      contentHash: digestClaimProposalBody(body),
    });
    return Object.freeze({ kind: 'PROPOSAL', proposal, body });
  }

  fileRebuttal(
    claim: Claim & { readonly status: 'CORROBORATED' },
    draft: CivicRebuttalDraftV1,
    recordedAt: UtcInstant,
  ): Result<
    { readonly claim: Claim & { readonly status: 'CHALLENGED' }; readonly anchorDigest: string },
    string
  > {
    const challenged = recordSubjectRebuttal(claim, recordedAt);
    if (!isOk(challenged)) {
      return err(challenged.error.message);
    }
    const sealed = sealRebuttalAnchor(draft);
    return ok(Object.freeze({ claim: challenged.value, anchorDigest: sealed.digest }));
  }

  recordBondedChallenge(bond: CivicChallengeBondV1): Result<string, string> {
    if (bond.bondMinor < CIP_MIN_CHALLENGE_BOND_MINOR) {
      return err('bond below minimum');
    }
    return ok(digestChallengeBond(bond));
  }
}