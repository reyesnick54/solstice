import type { ClaimId, ClaimStatus } from '../status/status.ts';
import type { CipSubjectKind } from '../subjects.ts';

export type EpochPseudonym = string & { readonly __brand: 'EpochPseudonym' };

export type RevealedBallotV1 = Readonly<{
  readonly nullifier: string;
  readonly epochPseudonym: EpochPseudonym;
  /** Support strength in Q32.32 on [0, ONE]. */
  readonly ratingQ32: bigint;
  /** Signed viewpoint coordinate from folded credential (Q32.32). */
  readonly viewpointQ32: bigint;
}>;

export type VerifierTrackRecordV1 = Readonly<{
  readonly epochPseudonym: EpochPseudonym;
  readonly correctCount: bigint;
  readonly totalCount: bigint;
  readonly brierSumQ32: bigint;
}>;

export type ClaimVerificationContextV1 = Readonly<{
  readonly claimId: ClaimId;
  readonly subjectKind: CipSubjectKind;
  readonly sourceId: string;
  readonly citedSnapshotIds: readonly string[];
  readonly citedRevisionDigests: readonly string[];
  readonly status: ClaimStatus;
  readonly challengeWindowOpenedAtUtc: string;
  readonly successfulChallenge: boolean;
}>;

export type BridgingMetricsV1 = Readonly<{
  readonly coreInterceptQ32: bigint;
  readonly weightedSupportQ32: bigint;
  readonly supportingDispersionQ32: bigint;
  readonly opposingDispersionQ32: bigint;
  readonly coordinationFlagged: boolean;
}>;

export type CoordinationFlagRecordV1 = Readonly<{
  readonly schemaVersion: 'cip.coordination_flag.v1';
  readonly epochId: string;
  readonly flaggedPseudonyms: readonly EpochPseudonym[];
  readonly clusterDigest: string;
}>;