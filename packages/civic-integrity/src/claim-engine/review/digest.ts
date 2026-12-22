import { civicRecordDigest } from '../../codec/hash.ts';
import type { CipReviewActionRecord, CipReviewTaskRecord, CipReviewWorkItemV1 } from './types.ts';

export function reviewTaskDigest(task: CipReviewTaskRecord): string {
  return civicRecordDigest('sunrey/civic/review_task/v1', {
    taskId: task.taskId,
    taskType: task.taskType,
    status: task.status,
    claimId: task.claimId,
    snapshotId: task.snapshotId,
    reasonCode: task.reasonCode,
    openedAtUtc: task.openedAtUtc,
    dueAtUtc: task.dueAtUtc,
    escalatedAtUtc: task.escalatedAtUtc,
    subjectRef: task.subjectRef,
  });
}

export function reviewActionDigest(action: CipReviewActionRecord): string {
  return civicRecordDigest('sunrey/civic/review_action/v1', {
    actionId: action.actionId,
    taskId: action.taskId,
    operatorId: action.operatorId,
    reasonCode: action.reasonCode,
    recordedAtUtc: action.recordedAtUtc,
    detail: action.detail,
  });
}

export function reviewWorkItemDigest(item: CipReviewWorkItemV1): string {
  return civicRecordDigest('sunrey/civic/review_work_item/v1', {
    schemaVersion: item.schemaVersion,
    taskId: item.taskId,
    taskType: item.taskType,
    sizeClass: item.sizeClass,
    reviewerPseudonym: item.reviewerPseudonym,
    completedAtUtc: item.completedAtUtc,
    legalReviewState: item.legalReviewState,
  });
}

export function reviewerPseudonymForTask(operatorId: string, taskId: string): string {
  return civicRecordDigest('sunrey/civic/review_work_item/v1', {
    pseudonymScope: 'cip.review.reviewer',
    operatorId,
    taskId,
  });
}