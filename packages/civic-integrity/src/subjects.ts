/** Institutional CIP subjects (I2). Natural persons are excluded. */
export const CIP_SUBJECT_KINDS = ['PUBLIC_AUTHORITY', 'INSTITUTION', 'JURISDICTION'] as const;

export type CipSubjectKind = (typeof CIP_SUBJECT_KINDS)[number];

export type CipInstitutionalSubjectId = string & { readonly __brand: 'CipInstitutionalSubjectId' };

export type CipInstitutionalSubject = Readonly<{
  subjectId: CipInstitutionalSubjectId;
  kind: CipSubjectKind;
  displayName: string;
  jurisdictionCode?: string;
}>;

export function asInstitutionalSubjectId(value: string): CipInstitutionalSubjectId {
  if (value.length === 0) {
    throw new Error('CIP subject id must be non-empty');
  }
  return value as CipInstitutionalSubjectId;
}

export function isCipSubjectKind(value: string): value is CipSubjectKind {
  return (CIP_SUBJECT_KINDS as readonly string[]).includes(value);
}

export function assertInstitutionalSubject(subject: CipInstitutionalSubject): void {
  if (!isCipSubjectKind(subject.kind)) {
    throw new Error(`Invalid CIP subject kind: ${subject.kind}`);
  }
}