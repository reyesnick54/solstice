import type { UtcInstant } from '@solstice/domain';

import {
  ParticipationEpochRegistry,
  ParticipationTokenKeyRegistry,
  type ParticipationTokenV1,
} from '../privacy/participation-tokens.ts';
import type { AssignmentEpochRecord } from '../verification/assignment.ts';
import { InMemoryBallotStore, type BallotCommitmentSubmission, type BallotPlaintext, type BallotWindow } from '../verification/ballots.ts';
import type { EpochVerifierRegistration, VerifierIssuerRegistry } from '../verification/identity.ts';

/** In-memory PoBV port for Wave 9 verification HTTP handlers (simulation / testnet fixture). */
export type SkyreyVerificationApiContext = Readonly<{
  readonly networkId: string;
  readonly issuerRegistry: VerifierIssuerRegistry;
  readonly tokenKeys: ParticipationTokenKeyRegistry;
  readonly epochRegistry: ParticipationEpochRegistry;
  readonly ballotStore: InMemoryBallotStore;
  readonly ballotWindow: BallotWindow;
  readonly assignmentByEpoch: ReadonlyMap<string, AssignmentEpochRecord>;
  readonly clock: () => UtcInstant;
}>;

export type RegisterVerifierRequest = Readonly<{
  readonly epochId: string;
  readonly token: ParticipationTokenV1;
  readonly recordPublicKeyHex: string;
  readonly recordSignatureHex: string;
  readonly subjectConflictIds: readonly string[];
  readonly languages: readonly string[];
}>;

export type CommitBallotRequest = Readonly<{
  readonly epochId: string;
  readonly submission: BallotCommitmentSubmission;
}>;

export type RevealBallotRequest = Readonly<{
  readonly epochId: string;
  readonly ballot: BallotPlaintext;
}>;