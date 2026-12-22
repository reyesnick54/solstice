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

export function recordAbstention(
  claim: Claim & { readonly status: 'PROPOSED' },
  recordedAt: UtcInstant,
): Result<Claim & { readonly status: 'ABSTAINED' }, TransitionRefusal> {
  return applyTransition(claim, 'ABSTAINED', recordedAt);
}

/** Institutional rebuttal (I7) — non-gated intake to CHALLENGED from CORROBORATED only. */
export function recordSubjectRebuttal(
  claim: Claim & { readonly status: 'CORROBORATED' },
  recordedAt: UtcInstant,
): Result<Claim & { readonly status: 'CHALLENGED' }, TransitionRefusal> {
  return applyTransition(claim, 'CHALLENGED', recordedAt);
}