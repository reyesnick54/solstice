/**
 * Shared CIP event constraints (Wave 0). Subjects are institutions only (I2).
 * Verifier references are epoch pseudonyms or nullifiers only (I3).
 */

import type { CivicSubjectKind } from '../graph/subject.ts';

export { CIVIC_SUBJECT_KINDS, type CivicSubjectKind } from '../graph/subject.ts';

export const CIVIC_LEGAL_REVIEW_STATE = 'RESEARCH_REQUIRED' as const;
export type CivicLegalReviewState = typeof CIVIC_LEGAL_REVIEW_STATE;

/** Keys that must never appear on CIP events, evidence, or wire records (I3, political denylist). */
export const CIVIC_DENYLISTED_FIELD_KEYS = [
  'politicalOpinion',
  'politicalVote',
  'vote',
  'party',
  'partyAffiliation',
  'affiliation',
  'belief',
  'personId',
  'customerId',
  'identityId',
  'nationalId',
  'legalName',
  'email',
  'phone',
] as const;

export type EpochPseudonymRef = {
  readonly kind: 'EPOCH_PSEUDONYM';
  readonly epochPseudonym: string;
};

export type NullifierRef = {
  readonly kind: 'NULLIFIER';
  readonly nullifier: string;
};

export type VerifierReference = EpochPseudonymRef | NullifierRef;

/** Institution subject fields carried on CIP domain events (not the full graph record). */
export type CivicEventSubjectRef = {
  readonly subjectKind: CivicSubjectKind;
  readonly subjectId: string;
};

export const CIVIC_EVENT_TYPES = [
  'CivicSourceAdmitted',
  'CivicSourceSuspended',
  'EvidenceSnapshotRecorded',
  'SourceRevisionDetected',
  'SourceAbsenceAttested',
  'CommitmentRegistered',
  'ClaimProposed',
  'ClaimAbstained',
  'ClaimAssigned',
  'BallotCommitted',
  'BallotRevealed',
  'VerificationEpochSettled',
  'ClaimStatusChanged',
  'RebuttalFiled',
  'ChallengeResolved',
  'VerifierLevelChanged',
  'LensVersionPublished',
  'SkyEmissionComputed',
  'SkySettlementRecorded',
  'SkyDistributionReversed',
  'SkyVoucherIssued',
  'SkyVoucherRedeemed',
  'SkyListingApproved',
  'ConductEventRecorded',
  'ConductLinkRecorded',
] as const;

export type CivicEventTypeName = (typeof CIVIC_EVENT_TYPES)[number];

export function assertNoDenylistedFields(value: unknown, path = 'payload'): void {
  if (value === null || typeof value !== 'object') {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertNoDenylistedFields(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if ((CIVIC_DENYLISTED_FIELD_KEYS as readonly string[]).includes(key)) {
      throw new TypeError(`CIP denylisted field ${key} at ${path}`);
    }
    assertNoDenylistedFields(child, `${path}.${key}`);
  }
}

export function assertVerifierReference(ref: VerifierReference, path: string): void {
  if (ref.kind === 'EPOCH_PSEUDONYM') {
    if (typeof ref.epochPseudonym !== 'string' || ref.epochPseudonym.length === 0) {
      throw new TypeError(`${path}: epochPseudonym required`);
    }
    return;
  }
  if (ref.kind === 'NULLIFIER') {
    if (typeof ref.nullifier !== 'string' || ref.nullifier.length === 0) {
      throw new TypeError(`${path}: nullifier required`);
    }
    return;
  }
  throw new TypeError(`${path}: invalid verifier reference`);
}