import type { UtcInstant } from '@solstice/domain';

import type { ClaimId } from '../../status/status.ts';
import { reviewActionDigest, reviewTaskDigest } from './digest.ts';
import type {
  CipReviewActionEvidenceV1,
  CipReviewTaskEvidenceV1,
} from './evidence.ts';
import { appendReviewStore, createReviewQueueStore, type ReviewQueueStore } from './store.ts';
import { CIP_REVIEW_DEFAULT_SLA_MS, isPastDue, utcInstantPlusMs } from './sla.ts';
import type {
  CipReviewActionRecord,
  CipReviewReasonCode,
  CipReviewTaskRecord,
  CipReviewTaskType,
} from './types.ts';

export type CivicReviewSealPort = Readonly<{
  seal(kind: string, payload: unknown): Readonly<{ readonly evidenceId: string; readonly payloadSha256: string }>;
}>;

export type EnqueueReviewTaskInput = Readonly<{
  readonly taskId: string;
  readonly taskType: CipReviewTaskType;
  readonly reasonCode: CipReviewReasonCode;
  readonly openedAtUtc: UtcInstant;
  readonly claimId?: ClaimId;
  readonly snapshotId?: string;
  readonly subjectRef?: string;
  readonly slaMs?: number;
}>;

export function enqueueReviewTask(
  store: ReviewQueueStore,
  input: EnqueueReviewTaskInput,
  evidence: CivicReviewSealPort,
): { readonly store: ReviewQueueStore; readonly task: CipReviewTaskRecord } {
  if (store.tasks.has(input.taskId)) {
    throw new TypeError(`duplicate review task ${input.taskId}`);
  }
  const slaMs = input.slaMs ?? CIP_REVIEW_DEFAULT_SLA_MS;
  const task: CipReviewTaskRecord = Object.freeze({
    taskId: input.taskId,
    taskType: input.taskType,
    status: 'OPEN',
    claimId: input.claimId ?? null,
    snapshotId: input.snapshotId ?? null,
    reasonCode: input.reasonCode,
    openedAtUtc: input.openedAtUtc,
    dueAtUtc: utcInstantPlusMs(input.openedAtUtc, slaMs),
    escalatedAtUtc: null,
    subjectRef: input.subjectRef ?? null,
  });
  const payload: CipReviewTaskEvidenceV1 = Object.freeze({
    schemaVersion: 'cip.review_task_evidence.v1',
    task,
    legalReviewState: 'RESEARCH_REQUIRED',
  });
  evidence.seal('cip.review_task.v1', { taskDigest: reviewTaskDigest(task), payload });
  const next = appendReviewStore(store, [task], [], []);
  return { store: next, task };
}

export function escalateDueReviewTasks(
  store: ReviewQueueStore,
  nowUtc: UtcInstant,
  evidence: CivicReviewSealPort,
): { readonly store: ReviewQueueStore; readonly escalated: readonly CipReviewTaskRecord[] } {
  const updated: CipReviewTaskRecord[] = [];
  const actions: CipReviewActionRecord[] = [];
  for (const task of store.tasks.values()) {
    if (task.status !== 'OPEN' || !isPastDue(task.dueAtUtc, nowUtc)) {
      continue;
    }
    const nextTask: CipReviewTaskRecord = Object.freeze({
      ...task,
      status: 'ESCALATED',
      escalatedAtUtc: nowUtc,
    });
    updated.push(nextTask);
    const action: CipReviewActionRecord = Object.freeze({
      actionId: `${task.taskId}:escalation:${nowUtc}`,
      taskId: task.taskId,
      operatorId: 'cip.review.sla.monitor',
      reasonCode: 'ESCALATION_SLA_BREACHED',
      recordedAtUtc: nowUtc,
      detail: 'service-level timer escalated open review task',
    });
    actions.push(action);
    evidence.seal('cip.review_action.v1', {
      actionDigest: reviewActionDigest(action),
      payload: Object.freeze({
        schemaVersion: 'cip.review_action_evidence.v1',
        action,
        legalReviewState: 'RESEARCH_REQUIRED',
      }) satisfies CipReviewActionEvidenceV1,
    });
    evidence.seal('cip.review_task.v1', {
      taskDigest: reviewTaskDigest(nextTask),
      payload: Object.freeze({
        schemaVersion: 'cip.review_task_evidence.v1',
        task: nextTask,
        legalReviewState: 'RESEARCH_REQUIRED',
      }) satisfies CipReviewTaskEvidenceV1,
    });
  }
  if (updated.length === 0) {
    return { store, escalated: Object.freeze([]) };
  }
  const next = appendReviewStore(store, updated, actions, []);
  return { store: next, escalated: Object.freeze(updated) };
}

export function replayReviewQueue(
  steps: readonly (
    | { readonly kind: 'enqueue'; readonly input: EnqueueReviewTaskInput }
    | { readonly kind: 'escalate'; readonly nowUtc: UtcInstant }
  )[],
  evidence: CivicReviewSealPort,
): ReviewQueueStore {
  let store = createReviewQueueStore();
  for (const step of steps) {
    if (step.kind === 'enqueue') {
      ({ store } = enqueueReviewTask(store, step.input, evidence));
      continue;
    }
    ({ store } = escalateDueReviewTasks(store, step.nowUtc, evidence));
  }
  return store;
}