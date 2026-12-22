import type { UtcInstant } from '@solstice/domain';

export type HumanReviewTaskV1 = Readonly<{
  readonly taskId: string;
  readonly claimId: string;
  readonly reason: 'BELOW_THRESHOLD' | 'BORDERLINE_CONFIDENCE' | 'FACT_VIEW_SCREEN' | 'PROMPT_INJECTION_FLAG';
  readonly enqueuedAt: UtcInstant;
  readonly modelReleaseId: string;
}>;

export class CipHumanReviewQueue {
  private readonly tasks: HumanReviewTaskV1[] = [];

  enqueue(task: HumanReviewTaskV1): void {
    this.tasks.push(Object.freeze(task));
  }

  list(): readonly HumanReviewTaskV1[] {
    return Object.freeze([...this.tasks]);
  }
}