import { ok, type Result, type UtcInstant } from '@solstice/domain';

import type { CipSubjectKind } from '../subjects.ts';
import { claimId, type Claim, createProposedClaim } from '../status/status.ts';
import type { CivicClaimContext } from './claim-context.ts';
import type { SubjectNotificationPort } from './ports.ts';
import { proposeCivicClaim, type CivicClaimProposal } from './propose.ts';

export type IntakeProposalInput = Readonly<{
  readonly claimId: string;
  readonly subjectKind: CipSubjectKind;
  readonly subjectId: string;
  readonly contentHash: string;
  readonly proposedAt: UtcInstant;
  readonly proposerRole: CivicClaimProposal['proposerRole'];
  readonly proposalId?: string;
}>;

export type DueProcessRefusalCode =
  | 'SUBJECT_MISMATCH'
  | 'MISSING_CITATIONS'
  | 'UNAUTHENTICATED_SUBJECT'
  | 'MISSING_BOND'
  | 'BOND_AMOUNT_MISMATCH'
  | 'ILLEGAL_STATUS';

export type DueProcessRefusal = Readonly<{
  readonly code: DueProcessRefusalCode;
  readonly message: string;
}>;

export function intakeProposedClaim(
  input: IntakeProposalInput,
  notifications: SubjectNotificationPort,
): Result<{ readonly proposal: CivicClaimProposal; readonly context: CivicClaimContext }, DueProcessRefusal> {
  const proposal = proposeCivicClaim({
    claimId: input.claimId,
    subjectId: input.subjectId,
    proposedAt: input.proposedAt,
    proposerRole: input.proposerRole,
    contentHash: input.contentHash,
    ...(input.proposalId !== undefined ? { proposalId: input.proposalId } : {}),
  });
  const claim = createProposedClaim({
    claimId: claimId(input.claimId),
    recordedAt: input.proposedAt,
  });
  const context: CivicClaimContext = Object.freeze({
    claim,
    subjectKind: input.subjectKind,
    subjectId: input.subjectId,
    proposalRecordedAt: input.proposedAt,
  });
  notifications.notifyProposalCreated(
    Object.freeze({
      claimId: input.claimId,
      subjectKind: input.subjectKind,
      subjectId: input.subjectId,
      proposedAt: input.proposedAt,
    }),
  );
  return ok(Object.freeze({ proposal, context }));
}