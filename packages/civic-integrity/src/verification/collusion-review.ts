import type { UtcInstant } from '@solstice/domain';

import { enqueueReviewTask, type CivicReviewSealPort } from '../claim-engine/review/queue.ts';
import type { ReviewQueueStore } from '../claim-engine/review/store.ts';
import type { CollusionDetectionResult } from './collusion.ts';

export function openCollusionReviewTasks(
  store: ReviewQueueStore,
  epoch: string,
  result: CollusionDetectionResult,
  openedAtUtc: UtcInstant,
  evidence: CivicReviewSealPort,
): { readonly store: ReviewQueueStore } {
  let next = store;
  let idx = 0;
  for (const [claimId, flagged] of result.coordinationFlags) {
    if (!flagged) {
      continue;
    }
    const enq = enqueueReviewTask(
      next,
      {
        taskId: `collusion:${epoch}:${claimId}:${idx}`,
        taskType: 'COLLUSION_COORDINATION',
        reasonCode: 'COLLUSION_COORDINATION_FLAG',
        openedAtUtc,
        claimId: claimId as import('../status/status.ts').ClaimId,
        subjectRef: epoch,
      },
      evidence,
    );
    next = enq.store;
    idx += 1;
  }
  return { store: next };
}