import { err, ok, type Result, type UtcInstant } from '@solstice/domain';

import { applyTransition } from '../../status/transitions.ts';
import type { Claim } from '../../status/status.ts';
import { assertCivicReviewCurator, type CivicReviewCuratorPrincipal } from './curator.ts';
import { reviewActionDigest } from './digest.ts';
import type { CipReviewActionEvidenceV1 } from './evidence.ts';
import { appendReviewStore, type ReviewQueueStore } from './store.ts';
import type { CivicReviewSealPort } from './queue.ts';
import type { CipReviewActionRecord, CipReviewReasonCode } from './types.ts';

export type PromoteAbstainedRefusalCode =
  | 'NOT_ABSTAINED'
  | 'TASK_MISMATCH'
  | 'SELF_REVIEW'
  | 'INSUFFICIENT_CURATORS'
  | 'ILLEGAL_TRANSITION';

export type PromoteAbstainedRefusal = Readonly<{
  readonly code: PromoteAbstainedRefusalCode;
  readonly detail: string;
}>;

export type PromotedHumanProposal = Readonly<{
  readonly claimId: string;
  readonly proposerRole: 'HUMAN';
  readonly promotedAtUtc: UtcInstant;
  readonly primaryCuratorId: string;
  readonly secondaryCuratorId: string;
}>;

export function recordPromotionApproval(args: {
  readonly store: ReviewQueueStore;
  readonly taskId: string;
  readonly claim: Claim;
  readonly curator: CivicReviewCuratorPrincipal;
  readonly reasonCode: Extract<
    CipReviewReasonCode,
    'PROMOTION_PRIMARY_APPROVAL' | 'PROMOTION_SECONDARY_APPROVAL'
  >;
  readonly recordedAtUtc: UtcInstant;
  readonly evidence: CivicReviewSealPort;
  readonly proposerOperatorId: string;
}):
  | Readonly<{ readonly ok: true; readonly store: ReviewQueueStore; readonly action: CipReviewActionRecord }>
  | (PromoteAbstainedRefusal & Readonly<{ readonly ok: false }>) {
  if (args.claim.status !== 'ABSTAINED') {
    return { ok: false, code: 'NOT_ABSTAINED', detail: args.claim.claimId };
  }
  assertCivicReviewCurator(args.curator);
  if (args.curator.operatorId === args.proposerOperatorId) {
    return { ok: false, code: 'SELF_REVIEW', detail: 'proposer cannot approve their own abstained work' };
  }
  const task = args.store.tasks.get(args.taskId);
  if (!task || task.claimId !== args.claim.claimId) {
    return { ok: false, code: 'TASK_MISMATCH', detail: args.taskId };
  }
  const prior = args.store.actions.filter(
    (a) => a.taskId === args.taskId && a.reasonCode.startsWith('PROMOTION_'),
  );
  if (prior.some((a) => a.operatorId === args.curator.operatorId)) {
    return { ok: false, code: 'SELF_REVIEW', detail: 'duplicate curator approval on task' };
  }
  const action: CipReviewActionRecord = Object.freeze({
    actionId: `${args.taskId}:${args.reasonCode}:${args.curator.operatorId}`,
    taskId: args.taskId,
    operatorId: args.curator.operatorId,
    reasonCode: args.reasonCode,
    recordedAtUtc: args.recordedAtUtc,
    detail: null,
  });
  args.evidence.seal('cip.review_action.v1', {
    actionDigest: reviewActionDigest(action),
    payload: Object.freeze({
      schemaVersion: 'cip.review_action_evidence.v1',
      action,
      legalReviewState: 'RESEARCH_REQUIRED',
    }) satisfies CipReviewActionEvidenceV1,
  });
  const next = appendReviewStore(args.store, [], [action], []);
  return { ok: true, store: next, action };
}

export function finalizeAbstainedPromotion(args: {
  readonly store: ReviewQueueStore;
  readonly taskId: string;
  readonly claim: Claim & { readonly status: 'ABSTAINED' };
  readonly recordedAtUtc: UtcInstant;
  readonly evidence: CivicReviewSealPort;
}): Result<
  Readonly<{
    readonly store: ReviewQueueStore;
    readonly claim: Claim & { readonly status: 'PROPOSED' };
    readonly promotion: PromotedHumanProposal;
  }>,
  PromoteAbstainedRefusal
> {
  const approvals = args.store.actions.filter(
    (a) =>
      a.taskId === args.taskId &&
      (a.reasonCode === 'PROMOTION_PRIMARY_APPROVAL' || a.reasonCode === 'PROMOTION_SECONDARY_APPROVAL'),
  );
  if (approvals.length < 2) {
    return err({ code: 'INSUFFICIENT_CURATORS', detail: 'two distinct curator approvals required' });
  }
  const operators = new Set(approvals.map((a) => a.operatorId));
  if (operators.size < 2) {
    return err({ code: 'INSUFFICIENT_CURATORS', detail: 'curators must be distinct' });
  }
  const transitioned = applyTransition(args.claim, 'PROPOSED', args.recordedAtUtc);
  if (!transitioned.ok) {
    return err({ code: 'ILLEGAL_TRANSITION', detail: transitioned.error.message });
  }
  const ordered = [...approvals].sort((a, b) => a.recordedAtUtc.localeCompare(b.recordedAtUtc));
  const promotion: PromotedHumanProposal = Object.freeze({
    claimId: args.claim.claimId,
    proposerRole: 'HUMAN',
    promotedAtUtc: args.recordedAtUtc,
    primaryCuratorId: ordered[0]!.operatorId,
    secondaryCuratorId: ordered[1]!.operatorId,
  });
  args.evidence.seal('cip.claim.promoted_from_abstention.v1', promotion);
  return ok({
    store: args.store,
    claim: transitioned.value as Claim & { readonly status: 'PROPOSED' },
    promotion,
  });
}