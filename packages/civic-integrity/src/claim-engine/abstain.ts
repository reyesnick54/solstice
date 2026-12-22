import { err, ok, type Result, type UtcInstant } from '@solstice/domain';

import { applyTransition } from '../status/transitions.ts';
import type { Claim } from '../status/status.ts';
import { routeEngineUnresolvedToReview } from './route.ts';
import type { CivicReviewSealPort } from './review/queue.ts';
import type { ReviewQueueStore } from './review/store.ts';

export function abstainFromProposal(args: {
  readonly store: ReviewQueueStore;
  readonly taskId: string;
  readonly claim: Claim & { readonly status: 'PROPOSED' };
  readonly recordedAtUtc: UtcInstant;
  readonly evidence: CivicReviewSealPort;
}): Result<
  Readonly<{
    readonly store: ReviewQueueStore;
    readonly claim: Claim & { readonly status: 'ABSTAINED' };
    readonly taskId: string;
  }>,
  { readonly code: 'ILLEGAL_TRANSITION'; readonly message: string }
> {
  const transitioned = applyTransition(args.claim, 'ABSTAINED', args.recordedAtUtc);
  if (!transitioned.ok) {
    return err({ code: 'ILLEGAL_TRANSITION', message: transitioned.error.message });
  }
  const claim = transitioned.value as Claim & { readonly status: 'ABSTAINED' };
  const routed = routeEngineUnresolvedToReview({
    store: args.store,
    taskId: args.taskId,
    claimId: claim.claimId,
    openedAtUtc: args.recordedAtUtc,
    evidence: args.evidence,
    reason: Object.freeze({
      kind: 'ABSTAINED',
      reasonCode: 'ABSTAINED_LOW_CONFIDENCE',
    }),
  });
  return ok({ store: routed.store, claim, taskId: routed.taskId });
}