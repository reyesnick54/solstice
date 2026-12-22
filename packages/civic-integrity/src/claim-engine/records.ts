import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest, claimEngineProposalDigest } from '../codec/hash.ts';
import type { ClaimEngineBindingVersions } from './bindings.ts';
import { digestClaimEngineBinding } from './bindings.ts';

export const CIP_CLAIM_PROPOSAL_BATCH_SCHEMA = 'cip.claim_proposal_batch.v1' as const;

export type ClaimEngineRecordKind =
  | 'PROPOSAL'
  | 'ABSTENTION'
  | 'REJECTION'
  | 'STANCE_RECORD'
  | 'REVIEW_DECISION'
  | 'REBUTTAL';

export type ClaimEngineOutputRecord = Readonly<{
  readonly recordId: string;
  readonly kind: ClaimEngineRecordKind;
  readonly claimId: string;
  readonly subjectId: string;
  readonly recordedAtUtc: string;
  readonly recordDigest: string;
  readonly vaultKind: string;
  readonly vaultPayload: unknown;
}>;

export function digestClaimEngineStructuredOutput(payload: unknown): string {
  return civicRecordDigest('sunrey/civic/claim_engine_record/v1', {
    schemaVersion: 'cip.claim_engine_structured_output.v1',
    payload,
  });
}

export function buildProposalRecord(input: {
  readonly recordId: string;
  readonly claimId: string;
  readonly subjectId: string;
  readonly contentHash: string;
  readonly structuredOutput: unknown;
  readonly binding: ClaimEngineBindingVersions;
  readonly recordedAt: UtcInstant;
}): ClaimEngineOutputRecord {
  const structuredOutputDigest = digestClaimEngineStructuredOutput(input.structuredOutput);
  const bindingDigest = digestClaimEngineBinding(input.binding);
  const proposalDigest = claimEngineProposalDigest({
    claimId: input.claimId,
    subjectId: input.subjectId,
    contentHash: input.contentHash,
    structuredOutputDigest,
    bindingDigest,
  });
  const vaultPayload = Object.freeze({
    schemaVersion: CIP_CLAIM_PROPOSAL_BATCH_SCHEMA,
    recordId: input.recordId,
    kind: 'PROPOSAL',
    claimId: input.claimId,
    subjectId: input.subjectId,
    contentHash: input.contentHash,
    proposalDigest,
    binding: input.binding,
    structuredOutput: input.structuredOutput,
    recordedAtUtc: input.recordedAt as string,
  });
  return Object.freeze({
    recordId: input.recordId,
    kind: 'PROPOSAL',
    claimId: input.claimId,
    subjectId: input.subjectId,
    recordedAtUtc: input.recordedAt as string,
    recordDigest: proposalDigest,
    vaultKind: 'cip.claim_engine.proposal.v1',
    vaultPayload,
  });
}

export function buildAbstentionRecord(input: {
  readonly recordId: string;
  readonly claimId: string;
  readonly subjectId: string;
  readonly reasonCode: string;
  readonly binding: ClaimEngineBindingVersions;
  readonly recordedAt: UtcInstant;
}): ClaimEngineOutputRecord {
  const vaultPayload = Object.freeze({
    schemaVersion: CIP_CLAIM_PROPOSAL_BATCH_SCHEMA,
    recordId: input.recordId,
    kind: 'ABSTENTION',
    claimId: input.claimId,
    subjectId: input.subjectId,
    reasonCode: input.reasonCode,
    binding: input.binding,
    recordedAtUtc: input.recordedAt as string,
  });
  const recordDigest = civicRecordDigest('sunrey/civic/claim_engine_record/v1', vaultPayload);
  return Object.freeze({
    recordId: input.recordId,
    kind: 'ABSTENTION',
    claimId: input.claimId,
    subjectId: input.subjectId,
    recordedAtUtc: input.recordedAt as string,
    recordDigest,
    vaultKind: 'cip.claim_engine.abstention.v1',
    vaultPayload,
  });
}

export function buildRejectionRecord(input: {
  readonly recordId: string;
  readonly claimId: string;
  readonly subjectId: string;
  readonly reasonCode: string;
  readonly binding: ClaimEngineBindingVersions;
  readonly recordedAt: UtcInstant;
}): ClaimEngineOutputRecord {
  const vaultPayload = Object.freeze({
    schemaVersion: CIP_CLAIM_PROPOSAL_BATCH_SCHEMA,
    recordId: input.recordId,
    kind: 'REJECTION',
    claimId: input.claimId,
    subjectId: input.subjectId,
    reasonCode: input.reasonCode,
    binding: input.binding,
    recordedAtUtc: input.recordedAt as string,
  });
  const recordDigest = civicRecordDigest('sunrey/civic/claim_engine_record/v1', vaultPayload);
  return Object.freeze({
    recordId: input.recordId,
    kind: 'REJECTION',
    claimId: input.claimId,
    subjectId: input.subjectId,
    recordedAtUtc: input.recordedAt as string,
    recordDigest,
    vaultKind: 'cip.claim_engine.rejection.v1',
    vaultPayload,
  });
}

export function buildStanceRecord(input: {
  readonly recordId: string;
  readonly claimId: string;
  readonly subjectId: string;
  readonly stanceDigest: string;
  readonly recordedAt: UtcInstant;
}): ClaimEngineOutputRecord {
  const vaultPayload = Object.freeze({
    schemaVersion: CIP_CLAIM_PROPOSAL_BATCH_SCHEMA,
    recordId: input.recordId,
    kind: 'STANCE_RECORD',
    claimId: input.claimId,
    subjectId: input.subjectId,
    stanceDigest: input.stanceDigest,
    recordedAtUtc: input.recordedAt as string,
  });
  const recordDigest = civicRecordDigest('sunrey/civic/claim_engine_record/v1', vaultPayload);
  return Object.freeze({
    recordId: input.recordId,
    kind: 'STANCE_RECORD',
    claimId: input.claimId,
    subjectId: input.subjectId,
    recordedAtUtc: input.recordedAt as string,
    recordDigest,
    vaultKind: 'cip.claim_engine.stance.v1',
    vaultPayload,
  });
}

export function buildReviewDecisionRecord(input: {
  readonly recordId: string;
  readonly claimId: string;
  readonly subjectId: string;
  readonly decisionCode: 'CLERK_ACCEPT' | 'CLERK_RETURN';
  readonly recordedAt: UtcInstant;
}): ClaimEngineOutputRecord {
  const vaultPayload = Object.freeze({
    schemaVersion: CIP_CLAIM_PROPOSAL_BATCH_SCHEMA,
    recordId: input.recordId,
    kind: 'REVIEW_DECISION',
    claimId: input.claimId,
    subjectId: input.subjectId,
    decisionCode: input.decisionCode,
    recordedAtUtc: input.recordedAt as string,
  });
  const recordDigest = civicRecordDigest('sunrey/civic/claim_engine_record/v1', vaultPayload);
  return Object.freeze({
    recordId: input.recordId,
    kind: 'REVIEW_DECISION',
    claimId: input.claimId,
    subjectId: input.subjectId,
    recordedAtUtc: input.recordedAt as string,
    recordDigest,
    vaultKind: 'cip.claim_engine.review_decision.v1',
    vaultPayload,
  });
}

export function buildRebuttalRecord(input: {
  readonly recordId: string;
  readonly claimId: string;
  readonly subjectId: string;
  readonly bodyDigest: string;
  readonly recordedAt: UtcInstant;
}): ClaimEngineOutputRecord {
  const vaultPayload = Object.freeze({
    schemaVersion: CIP_CLAIM_PROPOSAL_BATCH_SCHEMA,
    recordId: input.recordId,
    kind: 'REBUTTAL',
    claimId: input.claimId,
    subjectId: input.subjectId,
    bodyDigest: input.bodyDigest,
    recordedAtUtc: input.recordedAt as string,
  });
  const recordDigest = civicRecordDigest('sunrey/civic/claim_engine_record/v1', vaultPayload);
  return Object.freeze({
    recordId: input.recordId,
    kind: 'REBUTTAL',
    claimId: input.claimId,
    subjectId: input.subjectId,
    recordedAtUtc: input.recordedAt as string,
    recordDigest,
    vaultKind: 'cip.claim_engine.rebuttal.v1',
    vaultPayload,
  });
}