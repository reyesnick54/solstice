import type { UtcInstant } from '@solstice/domain';

export const CIVIC_SUBJECT_KINDS = Object.freeze([
  'PUBLIC_AUTHORITY',
  'INSTITUTION',
  'JURISDICTION',
] as const);

export type CivicSubjectKind = (typeof CIVIC_SUBJECT_KINDS)[number];

export type CivicInstitutionSubject = {
  readonly subjectId: string;
  readonly kind: CivicSubjectKind;
  readonly displayName: string;
  readonly jurisdictionCode: string;
  readonly registeredAt: UtcInstant;
};