import { proposeCompensatingEntry } from '../../../../events/src/operation/compensation.ts';
import type { ExecutionAuthority } from '../../../../permissions/src/execution-authority.ts';

import type { CompensationExecutionIntent } from './types.ts';

export const COMPENSATION_POSTS_WITHOUT_AUTHORITY = false as const;

export function planCompensation(input: CompensationExecutionIntent) {
  if (!input.authority) {
    throw new Error('compensation requires verified Execution Authority');
  }
  return proposeCompensatingEntry({
    originalJournalId: input.originalJournalId,
    operationId: `op_comp_${input.exceptionId}`,
    reason: input.reason,
  });
}

export function compensationReadyForPosting(
  proposal: ReturnType<typeof proposeCompensatingEntry>,
  authority: ExecutionAuthority | null,
): { readonly ready: boolean; readonly reason: string } {
  if (!authority) {
    return Object.freeze({ ready: false, reason: 'missing Execution Authority' });
  }
  if (!proposal.postsNewJournal || proposal.coordinatorCanPost) {
    return Object.freeze({ ready: false, reason: 'invalid compensation proposal' });
  }
  return Object.freeze({ ready: true, reason: 'authority_verified' });
}