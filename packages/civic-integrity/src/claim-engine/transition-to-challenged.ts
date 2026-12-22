import { err, type Result, type UtcInstant } from '@solstice/domain';

import type { Claim } from '../status/status.ts';
import { applyTransition, type TransitionRefusal } from '../status/transitions.ts';

type ChallengableFrom = 'CORROBORATED' | 'NEEDS_EVIDENCE' | 'OPEN' | 'DISPUTED';

function isChallengableFrom(status: Claim['status']): status is ChallengableFrom {
  return (
    status === 'CORROBORATED' ||
    status === 'NEEDS_EVIDENCE' ||
    status === 'OPEN' ||
    status === 'DISPUTED'
  );
}

/** Intake-only path into CHALLENGED (rebuttal / third-party challenge); no gate decision. */
export function transitionClaimToChallenged(
  claim: Claim,
  recordedAt: UtcInstant,
): Result<Claim & { readonly status: 'CHALLENGED' }, TransitionRefusal> {
  if (!isChallengableFrom(claim.status)) {
    return err({
      code: 'ILLEGAL_TRANSITION',
      message: `Transition ${claim.status} -> CHALLENGED is not allowed`,
    });
  }
  const from = claim as Claim & { readonly status: ChallengableFrom };
  return applyTransition(from, 'CHALLENGED', recordedAt);
}