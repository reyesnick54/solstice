import type { UtcInstant } from '@solstice/domain';

import type { CipCanonicalCitationRef } from '../sources/citation.ts';
import type { CipSubjectKind } from '../subjects.ts';
import type { Claim } from '../status/status.ts';

export type CivicClaimContext = Readonly<{
  readonly claim: Claim;
  readonly subjectKind: CipSubjectKind;
  readonly subjectId: string;
  readonly proposalRecordedAt: UtcInstant;
}>;

export type CivicRebuttalRecord = Readonly<{
  readonly rebuttalId: string;
  readonly claimId: string;
  readonly subjectKind: CipSubjectKind;
  readonly subjectId: string;
  readonly rebuttalAnchorDigest: string;
  readonly citations: readonly CipCanonicalCitationRef[];
  readonly filedAtUtc: UtcInstant;
}>;

export type CivicThirdPartyChallengeRecord = Readonly<{
  readonly challengeId: string;
  readonly claimId: string;
  readonly challengerMemberId: string;
  readonly bondLockId: string;
  readonly bondAmountMinor: bigint;
  readonly citations: readonly CipCanonicalCitationRef[];
  readonly filedAtUtc: UtcInstant;
}>;

export type CivicClaimDossier = Readonly<{
  readonly context: CivicClaimContext;
  readonly rebuttals: readonly CivicRebuttalRecord[];
  readonly thirdPartyChallenges: readonly CivicThirdPartyChallengeRecord[];
}>;