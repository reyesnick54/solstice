import type { ClaimId, ClaimStatus } from '../status/status.ts';
import type { CipSubjectKind } from '../subjects.ts';

export type ViewpointCampId = string;

export type VerifierPseudonym = string;

export type SimulationCredentialIssuerMode = 'SIMULATION_ISSUER_LINKABLE';

export type VerifierRecord = {
  readonly pseudonym: VerifierPseudonym;
  readonly issuerId: string;
  readonly viewpointCamp: ViewpointCampId;
  readonly credentialMode: SimulationCredentialIssuerMode;
  readonly isAttacker: boolean;
};

export type SimClaimSpec = {
  readonly claimId: ClaimId;
  readonly subjectKind: CipSubjectKind;
  readonly sourceAdmitted: boolean;
  readonly truthCorroborate: boolean;
  readonly isTargetPartisan: boolean;
  readonly challengeWindowElapsed: boolean;
};

export type BallotRating = bigint;

export type CommittedBallot = {
  readonly claimId: ClaimId;
  readonly pseudonym: VerifierPseudonym;
  readonly nullifier: string;
  readonly commitmentDigest: string;
  readonly commitInstantMs: bigint;
  readonly ratingQ32: BallotRating;
  readonly salt: string;
};

export type RevealedBallot = CommittedBallot & {
  readonly revealed: true;
};

export type BridgingOutcome = {
  readonly claimId: ClaimId;
  readonly bridgedScoreQ32: bigint;
  readonly quorumMet: boolean;
  readonly wilsonLowerQ32: bigint;
  readonly validBallotCount: number;
  readonly proposedStatus: ClaimStatus;
};

export type EpochSettlementRow = {
  readonly epochPseudonym: string;
  readonly deltaRMinor: bigint;
};