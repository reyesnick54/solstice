import type { UtcInstant } from '@solstice/domain';

export type CivicClaimProposal = {
  readonly proposalId: string;
  readonly claimId: string;
  readonly subjectId: string;
  readonly proposedAt: UtcInstant;
  readonly proposerRole: 'AI_ASSISTANT' | 'INSTITUTION_CLERK';
  readonly contentHash: string;
};

export function proposeCivicClaim(input: Omit<CivicClaimProposal, 'proposalId'> & { readonly proposalId?: string }): CivicClaimProposal {
  return Object.freeze({
    proposalId: input.proposalId ?? `cip-proposal-${input.claimId}`,
    claimId: input.claimId,
    subjectId: input.subjectId,
    proposedAt: input.proposedAt,
    proposerRole: input.proposerRole,
    contentHash: input.contentHash,
  });
}