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

/** L0 source snapshot view for L1 commitment byte-span checks (Wave 4). */

export type CivicEvidenceSnapshotRecord = Readonly<{
  readonly snapshotId: string;
  readonly sourceId: string;
  readonly snapshotDigest: string;
  /** Raw artefact bytes (immutable after admission). */
  readonly content: Uint8Array;
  readonly quarantined: boolean;
  readonly quarantineReasonCode: string | null;
  /** True when anchored on SunRey Chain via EvidenceAnchor. */
  readonly anchored: boolean;
  readonly anchoredAtUtc: string | null;
}>;