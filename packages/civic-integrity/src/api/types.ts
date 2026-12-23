import type { CipCanonicalCitationRef } from '../sources/citation.ts';
import type { CivicRebuttalReasonCode } from './rebuttal-codes.ts';
import type { CivicApiSourceRef } from './citations.ts';

export type CivicAnchorReference =
  | Readonly<{ readonly status: 'NOT_ANCHORED_YET' }>
  | Readonly<{ readonly status: 'ANCHORED'; readonly evidenceAnchorTxId: string; readonly batchId: string }>;

export type CivicDueProcessReceipt = Readonly<{
  readonly id: string;
  readonly claimId: string;
  readonly anchorReference: CivicAnchorReference;
  readonly considerationEpochId: string;
  readonly filedAtUtc: string;
}>;

export type CivicRebuttalView = Readonly<{
  readonly rebuttalId: string;
  readonly claimId: string;
  readonly subjectId: string;
  readonly reasonCode: CivicRebuttalReasonCode;
  readonly statement: string;
  readonly sources: readonly CivicApiSourceRef[];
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
  readonly sources: readonly CivicApiSourceRef[];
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

export type FileRebuttalRequest = Readonly<{
  readonly reasonCode: CivicRebuttalReasonCode;
  readonly statement: string;
  readonly sources: readonly CivicApiSourceRef[];
}>;

export type FileChallengeRequest = Readonly<{
  readonly bond: Readonly<{ readonly transferId: string; readonly lockId: string }>;
  readonly sources: readonly CivicApiSourceRef[];
  readonly statement?: string;
}>;

export type StoredRebuttalRow = Readonly<{
  readonly view: CivicRebuttalView;
  readonly citations: readonly CipCanonicalCitationRef[];
}>;

export type StoredChallengeRow = Readonly<{
  readonly view: CivicChallengeView;
  readonly citations: readonly CipCanonicalCitationRef[];
}>;