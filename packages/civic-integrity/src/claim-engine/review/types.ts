import type { UtcInstant } from '@solstice/domain';

import type { ClaimId } from '../../status/status.ts';

export const CIP_REVIEW_TASK_TYPES = [
  'ABSTAINED_PROPOSAL',
  'AMBIGUOUS_FACT_VIEW',
  'CONTRADICTION',
  'MALFORMED_EXTRACTION',
  'QUARANTINE_CLEARANCE',
  'COLLUSION_COORDINATION',
] as const;

export type CipReviewTaskType = (typeof CIP_REVIEW_TASK_TYPES)[number];

export const CIP_REVIEW_TASK_STATUSES = ['OPEN', 'ESCALATED', 'COMPLETED', 'DISMISSED'] as const;

export type CipReviewTaskStatus = (typeof CIP_REVIEW_TASK_STATUSES)[number];

/** Every human decision carries an explicit reason code (Wave 5 due process). */
export const CIP_REVIEW_REASON_CODES = [
  'ABSTAINED_LOW_CONFIDENCE',
  'ABSTAINED_POLICY_UNCERTAIN',
  'AMBIGUOUS_SOURCE_SPANS',
  'CONTRADICTING_EVIDENCE',
  'MALFORMED_CITATION',
  'PARTIAL_EXTRACTION',
  'QUARANTINE_REQUIRES_HUMAN',
  'PROMOTION_PRIMARY_APPROVAL',
  'PROMOTION_SECONDARY_APPROVAL',
  'DISMISS_NO_ACTION',
  'CLEAR_QUARANTINE_APPROVED',
  'ESCALATION_SLA_BREACHED',
  'COLLUSION_COORDINATION_FLAG',
] as const;

export type CipReviewReasonCode = (typeof CIP_REVIEW_REASON_CODES)[number];

export const CIP_REVIEW_WORK_SIZE_CLASSES = ['S', 'M', 'L'] as const;

export type CipReviewWorkSizeClass = (typeof CIP_REVIEW_WORK_SIZE_CLASSES)[number];

export type CipReviewTaskRecord = Readonly<{
  readonly taskId: string;
  readonly taskType: CipReviewTaskType;
  readonly status: CipReviewTaskStatus;
  readonly claimId: ClaimId | null;
  readonly snapshotId: string | null;
  readonly reasonCode: CipReviewReasonCode;
  readonly openedAtUtc: UtcInstant;
  readonly dueAtUtc: UtcInstant;
  readonly escalatedAtUtc: UtcInstant | null;
  readonly subjectRef: string | null;
}>;

export type CipReviewActionRecord = Readonly<{
  readonly actionId: string;
  readonly taskId: string;
  readonly operatorId: string;
  readonly reasonCode: CipReviewReasonCode;
  readonly recordedAtUtc: UtcInstant;
  readonly detail: string | null;
}>;

export type CipReviewWorkItemV1 = Readonly<{
  readonly schemaVersion: 'cip.review_work_item.v1';
  readonly taskId: string;
  readonly taskType: CipReviewTaskType;
  readonly sizeClass: CipReviewWorkSizeClass;
  readonly reviewerPseudonym: string;
  readonly completedAtUtc: UtcInstant;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
}>;