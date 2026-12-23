export type BallotRevealState = 'REVEALED' | 'NON_REVEAL';

export type RevealedBallot = Readonly<{
  readonly nullifier: string;
  readonly epochPseudonym: string;
  readonly probabilityQ32: bigint;
  readonly revealState: BallotRevealState;
}>;

export type GateChallengeState = Readonly<{
  readonly challengeWindowElapsed: boolean;
  readonly pendingChallenge: boolean;
}>;

export type GateSourceAdmission = Readonly<{
  readonly sourceId: string;
  readonly revisionDigest: string;
  readonly admitted: boolean;
}>;

export type GateSubjectContext = Readonly<{
  readonly subjectKind: string;
  readonly privacyBundleOk: boolean;
}>;