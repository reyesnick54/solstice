import type { UtcInstant } from '@solstice/domain';

import { assertCivicReviewCurator, type CivicReviewCuratorPrincipal } from './curator.ts';
import { reviewActionDigest, reviewWorkItemDigest, reviewerPseudonymForTask } from './digest.ts';
import type { CipReviewActionEvidenceV1, CipReviewWorkItemEvidenceV1 } from './evidence.ts';
import { appendReviewStore, type ReviewQueueStore } from './store.ts';
import type { CivicReviewSealPort } from './queue.ts';
import type {
  CipReviewActionRecord,
  CipReviewReasonCode,
  CipReviewTaskRecord,
  CipReviewWorkItemV1,
  CipReviewWorkSizeClass,
} from './types.ts';

export function completeReviewTask(args: {
  readonly store: ReviewQueueStore;
  readonly taskId: string;
  readonly curator: CivicReviewCuratorPrincipal;
  readonly reasonCode: CipReviewReasonCode;
  readonly sizeClass: CipReviewWorkSizeClass;
  readonly recordedAtUtc: UtcInstant;
  readonly evidence: CivicReviewSealPort;
  readonly detail?: string;
}): Readonly<{
  readonly store: ReviewQueueStore;
  readonly task: CipReviewTaskRecord;
  readonly workItem: CipReviewWorkItemV1;
}> {
  const existing = args.store.tasks.get(args.taskId);
  if (!existing) {
    throw new TypeError(`review task ${args.taskId} not found`);
  }
  assertCivicReviewCurator(args.curator);
  const task: CipReviewTaskRecord = Object.freeze({
    ...existing,
    status: 'COMPLETED',
  });
  const action: CipReviewActionRecord = Object.freeze({
    actionId: `${args.taskId}:complete:${args.curator.operatorId}`,
    taskId: args.taskId,
    operatorId: args.curator.operatorId,
    reasonCode: args.reasonCode,
    recordedAtUtc: args.recordedAtUtc,
    detail: args.detail ?? null,
  });
  const workItem: CipReviewWorkItemV1 = Object.freeze({
    schemaVersion: 'cip.review_work_item.v1',
    taskId: args.taskId,
    taskType: existing.taskType,
    sizeClass: args.sizeClass,
    reviewerPseudonym: reviewerPseudonymForTask(args.curator.operatorId, args.taskId),
    completedAtUtc: args.recordedAtUtc,
    legalReviewState: 'RESEARCH_REQUIRED',
  });
  args.evidence.seal('cip.review_action.v1', {
    actionDigest: reviewActionDigest(action),
    payload: Object.freeze({
      schemaVersion: 'cip.review_action_evidence.v1',
      action,
      legalReviewState: 'RESEARCH_REQUIRED',
    }) satisfies CipReviewActionEvidenceV1,
  });
  args.evidence.seal('cip.review_work_item.v1', {
    workItemDigest: reviewWorkItemDigest(workItem),
    payload: Object.freeze({
      schemaVersion: 'cip.review_work_item_evidence.v1',
      workItem,
      legalReviewState: 'RESEARCH_REQUIRED',
    }) satisfies CipReviewWorkItemEvidenceV1,
  });
  const store = appendReviewStore(args.store, [task], [action], [workItem]);
  return { store, task, workItem };
}