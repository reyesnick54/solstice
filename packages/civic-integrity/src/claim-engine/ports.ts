import type { UtcInstant } from '@solstice/domain';

import type { CipSubjectKind } from '../subjects.ts';

export type SubjectProposalNotice = Readonly<{
  readonly claimId: string;
  readonly subjectKind: CipSubjectKind;
  readonly subjectId: string;
  readonly proposedAt: UtcInstant;
}>;

/** Simulated notification when a proposal concerns an institution (I7). */
export type SubjectNotificationPort = {
  readonly notifyProposalCreated: (notice: SubjectProposalNotice) => void;
};

export type InstitutionalAuthProof = Readonly<{
  readonly subjectId: string;
  readonly channelId: string;
  readonly authenticatedAt: UtcInstant;
}>;

/** Simulated authenticated institutional channel for free rebuttals. */
export type InstitutionalAuthPort = {
  readonly verifyInstitutionalChannel: (
    proof: InstitutionalAuthProof,
  ) => boolean;
};

export type ChallengeBondLockProof = Readonly<{
  readonly challengerMemberId: string;
  readonly lockId: string;
  readonly assetId: 'SKYREY_COIN';
  readonly amountMinor: bigint;
  readonly lockPurpose: 'ESCROW';
}>;

export type ChallengeBondPort = {
  readonly requireLockedBond: (expected: ChallengeBondLockProof) => boolean;
};