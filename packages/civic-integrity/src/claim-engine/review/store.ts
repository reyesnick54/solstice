import type {
  CipReviewActionRecord,
  CipReviewTaskRecord,
  CipReviewWorkItemV1,
} from './types.ts';

export type ReviewQueueStore = Readonly<{
  readonly tasks: ReadonlyMap<string, CipReviewTaskRecord>;
  readonly actions: readonly CipReviewActionRecord[];
  readonly workItems: readonly CipReviewWorkItemV1[];
}>;

export function createReviewQueueStore(
  tasks: readonly CipReviewTaskRecord[] = [],
  actions: readonly CipReviewActionRecord[] = [],
  workItems: readonly CipReviewWorkItemV1[] = [],
): ReviewQueueStore {
  const map = new Map<string, CipReviewTaskRecord>();
  for (const task of tasks) {
    map.set(task.taskId, task);
  }
  return Object.freeze({
    tasks: map,
    actions: Object.freeze([...actions]),
    workItems: Object.freeze([...workItems]),
  });
}

export function appendReviewStore(
  store: ReviewQueueStore,
  nextTasks: readonly CipReviewTaskRecord[],
  nextActions: readonly CipReviewActionRecord[],
  nextWorkItems: readonly CipReviewWorkItemV1[],
): ReviewQueueStore {
  const tasks = new Map(store.tasks);
  for (const task of nextTasks) {
    tasks.set(task.taskId, task);
  }
  return createReviewQueueStore(
    [...tasks.values()],
    [...store.actions, ...nextActions],
    [...store.workItems, ...nextWorkItems],
  );
}