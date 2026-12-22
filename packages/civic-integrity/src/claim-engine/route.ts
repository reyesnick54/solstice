import type { UtcInstant } from '@solstice/domain';

import type { ClaimId } from '../status/status.ts';
import { enqueueReviewTask, type CivicReviewSealPort, type EnqueueReviewTaskInput } from './review/queue.ts';
import type { ReviewQueueStore } from './review/store.ts';
import type { CipReviewReasonCode, CipReviewTaskType } from './review/types.ts';

export type EngineUnresolvedReason =
  | Readonly<{ readonly kind: 'ABSTAINED'; readonly reasonCode: CipReviewReasonCode }>
  | Readonly<{ readonly kind: 'AMBIGUOUS_FACT_VIEW'; readonly reasonCode: CipReviewReasonCode }>
  | Readonly<{ readonly kind: 'CONTRADICTION'; readonly reasonCode: CipReviewReasonCode }>
  | Readonly<{ readonly kind: 'MALFORMED_EXTRACTION'; readonly reasonCode: CipReviewReasonCode }>
  | Readonly<{
      readonly kind: 'QUARANTINE_CLEARANCE';
      readonly reasonCode: CipReviewReasonCode;
      readonly snapshotId: string;
    }>;

const REASON_TO_TASK: Record<EngineUnresolvedReason['kind'], CipReviewTaskType> = {
  ABSTAINED: 'ABSTAINED_PROPOSAL',
  AMBIGUOUS_FACT_VIEW: 'AMBIGUOUS_FACT_VIEW',
  CONTRADICTION: 'CONTRADICTION',
  MALFORMED_EXTRACTION: 'MALFORMED_EXTRACTION',
  QUARANTINE_CLEARANCE: 'QUARANTINE_CLEARANCE',
};

export function routeEngineUnresolvedToReview(args: {
  readonly store: ReviewQueueStore;
  readonly taskId: string;
  readonly claimId: ClaimId | null;
  readonly openedAtUtc: UtcInstant;
  readonly reason: EngineUnresolvedReason;
  readonly evidence: CivicReviewSealPort;
  readonly subjectRef?: string;
}): { readonly store: ReviewQueueStore; readonly taskId: string } {
  const taskType = REASON_TO_TASK[args.reason.kind];
  const input: EnqueueReviewTaskInput = Object.freeze({
    taskId: args.taskId,
    taskType,
    reasonCode: args.reason.reasonCode,
    openedAtUtc: args.openedAtUtc,
    ...(args.claimId === null ? {} : { claimId: args.claimId }),
    ...(args.reason.kind === 'QUARANTINE_CLEARANCE' ? { snapshotId: args.reason.snapshotId } : {}),
    ...(args.subjectRef === undefined ? {} : { subjectRef: args.subjectRef }),
  });
  const { store } = enqueueReviewTask(args.store, input, args.evidence);
  return { store, taskId: args.taskId };
}