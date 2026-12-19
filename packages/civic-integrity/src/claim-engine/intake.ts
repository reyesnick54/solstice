import { type Result, type UtcInstant } from '@solstice/domain';
import type { Claim } from '../status/status.ts';
import { applyTransition, type TransitionRefusal } from '../status/transitions.ts';

/** Proposal intake: submit a proposed claim for verification (no gate import). */
export function submitForVerification(
  claim: Claim & { readonly status: 'PROPOSED' },
  recordedAt: UtcInstant,
): Result<Claim & { readonly status: 'UNDER_VERIFICATION' }, TransitionRefusal> {
  return applyTransition(claim, 'UNDER_VERIFICATION', recordedAt);
}