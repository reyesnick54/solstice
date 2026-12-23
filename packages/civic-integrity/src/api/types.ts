export type CivicAnchorReference =
  | Readonly<{ readonly status: 'NOT_ANCHORED_YET' }>
  | Readonly<{ readonly status: 'ANCHORED'; readonly evidenceAnchorTxId: string; readonly batchId: string }>;

export type CivicRebuttalView = Readonly<{
  readonly rebuttalId: string;
  readonly claimId: string;
  readonly subjectId: string;
  readonly reasonCode: string;
  readonly statement: string;
  readonly rebuttalAnchorDigest: string;
  readonly filedAtUtc: string;
  readonly anchorReference: CivicAnchorReference;
  readonly considerationEpochId: string;
}>;

export type CivicChallengeView = Readonly<{
  readonly challengeId: string;
  readonly claimId: string;
  readonly bondLockId: string;
  readonly bondAmountMinor: string;
  readonly filedAtUtc: string;
  readonly anchorReference: CivicAnchorReference;
  readonly considerationEpochId: string;
}>;

export type CivicClaimApiView = Readonly<{
  readonly claimId: string;
  readonly subjectId: string;
  readonly subjectKind: string;
  readonly gateStatus: string;
  readonly intakeStatus: string;
  readonly anchoredRecord: Readonly<{
    readonly graphDigest: string;
    readonly evidenceBatchRoot: string | null;
    readonly merkleLeafCount: number;
  }>;
  readonly statusHistory: readonly Readonly<{
    readonly status: string;
    readonly recordedAt: string;
    readonly gateDecisionRef: string | null;
  }>[];
}>;

export type StoredRebuttalRow = Readonly<{
  readonly view: CivicRebuttalView;
}>;

export type StoredChallengeRow = Readonly<{
  readonly view: CivicChallengeView;
}>;