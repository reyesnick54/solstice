import type { UtcInstant } from '@solstice/domain';

import type { CipSubjectKind } from '../subjects.ts';

export const CIVIC_SOURCE_FAMILIES = [
  'OFFICIAL_GAZETTE',
  'BUDGET_PUBLICATION',
  'EXECUTION_REPORT',
  'STATISTICAL_RELEASE',
  'PROCUREMENT_NOTICE',
] as const;

export type CivicSourceFamily = (typeof CIVIC_SOURCE_FAMILIES)[number];

export type CivicSourceAdmissionRecord = Readonly<{
  sourceId: string;
  jurisdictionId: string;
  family: CivicSourceFamily;
  subjectKind: CipSubjectKind;
  subjectId: string;
  baseUrl: string;
  admissionPolicyVersion: string;
  admittedAtUtc: UtcInstant;
  legalReviewState: 'RESEARCH_REQUIRED';
  synthetic: true;
}>;