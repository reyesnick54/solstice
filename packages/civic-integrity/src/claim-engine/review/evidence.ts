import type { CipReviewActionRecord, CipReviewTaskRecord, CipReviewWorkItemV1 } from './types.ts';

export type CipReviewTaskEvidenceV1 = Readonly<{
  readonly schemaVersion: 'cip.review_task_evidence.v1';
  readonly task: CipReviewTaskRecord;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
}>;

export type CipReviewActionEvidenceV1 = Readonly<{
  readonly schemaVersion: 'cip.review_action_evidence.v1';
  readonly action: CipReviewActionRecord;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
}>;

export type CipReviewWorkItemEvidenceV1 = Readonly<{
  readonly schemaVersion: 'cip.review_work_item_evidence.v1';
  readonly workItem: CipReviewWorkItemV1;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
}>;

export const CIP_REVIEW_EVIDENCE_VAULT_KINDS = [
  'CIP_REVIEW_TASK_EVIDENCE',
  'CIP_REVIEW_ACTION_EVIDENCE',
  'CIP_REVIEW_WORK_ITEM_EVIDENCE',
] as const;