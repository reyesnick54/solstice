import type { UtcInstant } from '@solstice/domain';

import type {
  CivicEventSubjectRef,
  CivicLegalReviewState,
  VerifierReference,
} from './common.ts';

export type CivicVersionedEvent<T extends string, V extends number, P> = {
  readonly eventType: T;
  readonly schemaVersion: V;
  readonly occurredAt: UtcInstant;
  readonly payload: P;
};

type CivicBase = {
  readonly legalReviewState: CivicLegalReviewState;
};

export type CivicSourceAdmittedPayloadV1 = CivicEventSubjectRef &
  CivicBase & {
    readonly sourceId: string;
    readonly admissionPolicyVersion: string;
    readonly admittedAtUtc: UtcInstant;
  };

export type CivicSourceSuspendedPayloadV1 = CivicBase & {
  readonly sourceId: string;
  readonly suspensionReasonCode: string;
  readonly suspendedAtUtc: UtcInstant;
};

export type EvidenceSnapshotRecordedPayloadV1 = CivicBase & {
  readonly snapshotId: string;
  readonly sourceId: string;
  readonly snapshotDigest: string;
  readonly fetchedAtUtc: UtcInstant;
  readonly fetcherId: VerifierReference;
};

export type SourceRevisionDetectedPayloadV1 = CivicBase & {
  readonly sourceId: string;
  readonly priorHeadDigest: string;
  readonly newHeadDigest: string;
  readonly detectedAtUtc: UtcInstant;
};

export type SourceAbsenceAttestedPayloadV1 = CivicBase & {
  readonly sourceId: string;
  readonly absenceReasonCode: string;
  readonly attestedAtUtc: UtcInstant;
  readonly attesterId: VerifierReference;
};

export type CommitmentRegisteredPayloadV1 = CivicBase & {
  readonly commitmentId: string;
  readonly claimId: string;
  readonly commitmentDigest: string;
  readonly registeredAtUtc: UtcInstant;
};

export type ClaimProposedPayloadV1 = CivicEventSubjectRef &
  CivicBase & {
    readonly claimId: string;
    readonly sourceId: string;
    readonly claimDigest: string;
    readonly lensVersion: string;
    readonly proposedAtUtc: UtcInstant;
    readonly proposerRole: 'AI_PROPOSER' | 'HUMAN_PROPOSER';
  };

export type ClaimAbstainedPayloadV1 = CivicBase & {
  readonly claimId: string;
  readonly verifierId: VerifierReference;
  readonly abstainedAtUtc: UtcInstant;
};

export type ClaimAssignedPayloadV1 = CivicBase & {
  readonly claimId: string;
  readonly assigneeId: VerifierReference;
  readonly assignedAtUtc: UtcInstant;
};

export type BallotCommittedPayloadV1 = CivicBase & {
  readonly ballotCommitmentId: string;
  readonly claimId: string;
  readonly commitmentDigest: string;
  readonly committedAtUtc: UtcInstant;
  readonly verifierId: VerifierReference;
};

export type BallotRevealedPayloadV1 = CivicBase & {
  readonly claimId: string;
  readonly nullifier: string;
  readonly ratingMinorUnits: string;
  readonly confidencePpm: string;
  readonly salt: string;
  readonly revealedAtUtc: UtcInstant;
};

export type VerificationEpochSettledPayloadV1 = CivicBase & {
  readonly epochId: string;
  readonly epochRootDigest: string;
  readonly settledAtUtc: UtcInstant;
};

export type ClaimStatusChangedPayloadV1 = CivicBase & {
  readonly claimId: string;
  readonly fromStatus: string;
  readonly toStatus: string;
  readonly gateDecisionDigest: string;
  readonly changedAtUtc: UtcInstant;
};

export type RebuttalFiledPayloadV1 = CivicEventSubjectRef &
  CivicBase & {
    readonly rebuttalId: string;
    readonly claimId: string;
    readonly rebuttalAnchorDigest: string;
    readonly filedAtUtc: UtcInstant;
  };

export type ChallengeResolvedPayloadV1 = CivicBase & {
  readonly challengeId: string;
  readonly claimId: string;
  readonly resolutionCode: string;
  readonly resolvedAtUtc: UtcInstant;
};

export type VerifierLevelChangedPayloadV1 = CivicBase & {
  readonly verifierId: VerifierReference;
  readonly fromLevel: string;
  readonly toLevel: string;
  readonly changedAtUtc: UtcInstant;
};

export type LensVersionPublishedPayloadV1 = CivicBase & {
  readonly lensId: string;
  readonly lensVersion: string;
  readonly parametersDigest: string;
  readonly publishedAtUtc: UtcInstant;
};

export type SkyEmissionComputedPayloadV1 = CivicBase & {
  readonly emissionId: string;
  readonly epochId: string;
  readonly workUnitsMinor: string;
  readonly capMinor: string;
  readonly phiPpm: string;
  readonly emissionMinor: string;
  readonly inputDigests: readonly string[];
  readonly emissionDigest: string;
  readonly computedAtUtc: UtcInstant;
};

export type SkySettlementRecordedPayloadV1 = CivicBase & {
  readonly settlementId: string;
  readonly epochId: string;
  readonly settlementRootDigest: string;
  readonly recordedAtUtc: UtcInstant;
};

export type SkyDistributionReversedPayloadV1 = CivicBase & {
  readonly reversalId: string;
  readonly epochId: string;
  readonly reversalDigest: string;
  readonly recordedAtUtc: UtcInstant;
};

export type SkyVoucherIssuedPayloadV1 = CivicBase & {
  readonly voucherId: string;
  readonly nullifier: string;
  readonly amountMinorUnits: string;
  readonly issuedAtUtc: UtcInstant;
};

export type SkyVoucherRedeemedPayloadV1 = CivicBase & {
  readonly voucherId: string;
  readonly redemptionDigest: string;
  readonly redeemedAtUtc: UtcInstant;
};

export type SkyListingApprovedPayloadV1 = CivicBase & {
  readonly listingId: string;
  readonly instrumentRef: string;
  readonly approvedAtUtc: UtcInstant;
};

export type CivicSourceAdmittedV1 = CivicVersionedEvent<'CivicSourceAdmitted', 1, CivicSourceAdmittedPayloadV1>;
export type CivicSourceSuspendedV1 = CivicVersionedEvent<'CivicSourceSuspended', 1, CivicSourceSuspendedPayloadV1>;
export type EvidenceSnapshotRecordedV1 = CivicVersionedEvent<
  'EvidenceSnapshotRecorded',
  1,
  EvidenceSnapshotRecordedPayloadV1
>;
export type SourceRevisionDetectedV1 = CivicVersionedEvent<'SourceRevisionDetected', 1, SourceRevisionDetectedPayloadV1>;
export type SourceAbsenceAttestedV1 = CivicVersionedEvent<'SourceAbsenceAttested', 1, SourceAbsenceAttestedPayloadV1>;
export type CommitmentRegisteredV1 = CivicVersionedEvent<'CommitmentRegistered', 1, CommitmentRegisteredPayloadV1>;
export type ClaimProposedV1 = CivicVersionedEvent<'ClaimProposed', 1, ClaimProposedPayloadV1>;
export type ClaimAbstainedV1 = CivicVersionedEvent<'ClaimAbstained', 1, ClaimAbstainedPayloadV1>;
export type ClaimAssignedV1 = CivicVersionedEvent<'ClaimAssigned', 1, ClaimAssignedPayloadV1>;
export type BallotCommittedV1 = CivicVersionedEvent<'BallotCommitted', 1, BallotCommittedPayloadV1>;
export type BallotRevealedV1 = CivicVersionedEvent<'BallotRevealed', 1, BallotRevealedPayloadV1>;
export type VerificationEpochSettledV1 = CivicVersionedEvent<
  'VerificationEpochSettled',
  1,
  VerificationEpochSettledPayloadV1
>;
export type ClaimStatusChangedV1 = CivicVersionedEvent<'ClaimStatusChanged', 1, ClaimStatusChangedPayloadV1>;
export type RebuttalFiledV1 = CivicVersionedEvent<'RebuttalFiled', 1, RebuttalFiledPayloadV1>;
export type ChallengeResolvedV1 = CivicVersionedEvent<'ChallengeResolved', 1, ChallengeResolvedPayloadV1>;
export type VerifierLevelChangedV1 = CivicVersionedEvent<'VerifierLevelChanged', 1, VerifierLevelChangedPayloadV1>;
export type LensVersionPublishedV1 = CivicVersionedEvent<'LensVersionPublished', 1, LensVersionPublishedPayloadV1>;
export type SkyEmissionComputedV1 = CivicVersionedEvent<'SkyEmissionComputed', 1, SkyEmissionComputedPayloadV1>;
export type SkySettlementRecordedV1 = CivicVersionedEvent<'SkySettlementRecorded', 1, SkySettlementRecordedPayloadV1>;
export type SkyDistributionReversedV1 = CivicVersionedEvent<
  'SkyDistributionReversed',
  1,
  SkyDistributionReversedPayloadV1
>;
export type SkyVoucherIssuedV1 = CivicVersionedEvent<'SkyVoucherIssued', 1, SkyVoucherIssuedPayloadV1>;
export type SkyVoucherRedeemedV1 = CivicVersionedEvent<'SkyVoucherRedeemed', 1, SkyVoucherRedeemedPayloadV1>;
export type SkyListingApprovedV1 = CivicVersionedEvent<'SkyListingApproved', 1, SkyListingApprovedPayloadV1>;

export type ConductEventRecordedPayloadV1 = CivicBase & {
  readonly eventNodeId: string;
  readonly eventRef: string;
  readonly eventKind: string;
  readonly eventKindCatalogueVersion: string;
  readonly subjectNodeId: string;
  readonly snapshotDigest: string;
  readonly conductDigest: string;
  readonly curatorId: string;
  readonly recordedAtUtc: UtcInstant;
};

export type ConductLinkRecordedPayloadV1 = CivicBase & {
  readonly edgeId: string;
  readonly edgeKind: 'EVIDENCES' | 'CONCERNS';
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly linkDigest: string;
  readonly curatorId: string;
  readonly recordedAtUtc: UtcInstant;
};

export type ConductEventRecordedV1 = CivicVersionedEvent<
  'ConductEventRecorded',
  1,
  ConductEventRecordedPayloadV1
>;
export type ConductLinkRecordedV1 = CivicVersionedEvent<'ConductLinkRecorded', 1, ConductLinkRecordedPayloadV1>;

export type CivicDomainEvent =
  | CivicSourceAdmittedV1
  | CivicSourceSuspendedV1
  | EvidenceSnapshotRecordedV1
  | SourceRevisionDetectedV1
  | SourceAbsenceAttestedV1
  | CommitmentRegisteredV1
  | ClaimProposedV1
  | ClaimAbstainedV1
  | ClaimAssignedV1
  | BallotCommittedV1
  | BallotRevealedV1
  | VerificationEpochSettledV1
  | ClaimStatusChangedV1
  | RebuttalFiledV1
  | ChallengeResolvedV1
  | VerifierLevelChangedV1
  | LensVersionPublishedV1
  | SkyEmissionComputedV1
  | SkySettlementRecordedV1
  | SkyDistributionReversedV1
  | SkyVoucherIssuedV1
  | SkyVoucherRedeemedV1
  | SkyListingApprovedV1
  | ConductEventRecordedV1
  | ConductLinkRecordedV1;