import type { UtcInstant } from '@solstice/domain';

import { civicCommitmentDigest } from '../../codec/hash.ts';
import { digestCivicCommitment, type CivicCommitmentRecordV1 } from '../../codec/records.ts';
import type { CommitmentRegistrationEvidenceV1 } from '../../evidence/records.ts';
import type { CommitmentRegisteredPayloadV1 } from '../../events/types.ts';
import { assertInstitutionalSubject, type CipInstitutionalSubject } from '../../subjects.ts';
import type { CivicSnapshotLookupPort } from '../../sources/ports.ts';
import {
  assertPredicateCatalogVersion,
  CIP_PREDICATE_CATALOG_VERSION,
  resolveCommitmentUnit,
  resolvePredicateDefinition,
} from '../predicates/catalog.ts';
import type { CegBindsEdge, CegCreatesEdge } from '../edges.ts';
import { createCegEdgeStore, type CegEdgeStore } from '../edges.ts';
import type { CegCommitmentByteSpanRef, CegCommitmentNode, CegInstrumentNode, CegNodeStore, CegSubjectNode } from '../nodes.ts';
import { createCegNodeStore } from '../nodes.ts';
import { asCegVersion } from '../time.ts';
import {
  collectPoliticalDataFieldViolations,
  validateCegSubjectNode,
  type CegValidationIssue,
} from '../validate.ts';
import { validateCommitmentByteSpans } from './byte-span.ts';

/** Wave 4: commitments exist before claims; event schema still requires claimId. */
export const CIP_WAVE4_UNLINKED_CLAIM_ID = 'cip.claim.unlinked.v1' as const;

export type CommitmentRegistrationRefusalCode =
  | 'CATALOG_VERSION_UNSUPPORTED'
  | 'DUPLICATE_REGISTRATION'
  | 'DUPLICATE_COMMITMENT_NODE'
  | 'SELF_REVIEW'
  | 'PENDING_NOT_FOUND'
  | 'PENDING_ALREADY_FINALIZED'
  | 'SUBJECT_NOT_FOUND'
  | 'SUBJECT_NOT_INSTITUTIONAL'
  | 'INSTRUMENT_NOT_FOUND'
  | 'PREDICATE_UNKNOWN'
  | 'PREDICATE_UNIT_MISMATCH'
  | 'INVALID_TARGET_VALUE'
  | 'MISSING_DEADLINE'
  | 'MISSING_SCOPE'
  | 'NATURAL_PERSON_FIELD'
  | 'POLITICAL_DATA_FIELD'
  | 'BYTE_SPAN_ISSUE'
  | 'NODE_VALIDATION_FAILED';

export type CommitmentRegistrationRefusal = Readonly<{
  readonly ok: false;
  readonly code: CommitmentRegistrationRefusalCode;
  readonly detail: string;
  readonly issues?: readonly CegValidationIssue[] | readonly { readonly code: string; readonly path: string; readonly detail: string }[];
}>;

export type CommitmentRegistrationDraft = Readonly<{
  readonly registrationId: string;
  readonly commitmentId: string;
  readonly commitmentRef: string;
  readonly subjectNodeId: string;
  readonly instrumentNodeId: string;
  readonly predicateId: string;
  readonly predicateSchemaVersion: string;
  readonly predicateCatalogVersion: string;
  readonly unitId: string;
  readonly unitDimension: string;
  readonly targetValueMinor: bigint;
  readonly deadline: UtcInstant;
  readonly scope: string;
  readonly byteSpanRefs: readonly CegCommitmentByteSpanRef[];
  readonly description: string;
  readonly validTime: UtcInstant;
  readonly knowableAt: UtcInstant;
  readonly recordedAt: UtcInstant;
}>;

export type PendingCommitmentRegistration = Readonly<{
  readonly registrationId: string;
  readonly proposedBy: string;
  readonly approvedBy: string | null;
  readonly status: 'PENDING_REVIEW';
  readonly draft: CommitmentRegistrationDraft;
}>;

export type CommitmentRegistrationStore = Readonly<{
  readonly pending: ReadonlyMap<string, PendingCommitmentRegistration>;
  readonly finalizedRegistrationIds: ReadonlySet<string>;
}>;

export function createCommitmentRegistrationStore(
  pending: readonly PendingCommitmentRegistration[] = [],
  finalizedRegistrationIds: readonly string[] = [],
): CommitmentRegistrationStore {
  const pendingMap = new Map<string, PendingCommitmentRegistration>();
  for (const entry of pending) {
    pendingMap.set(entry.registrationId, entry);
  }
  const finalized = new Set(finalizedRegistrationIds);
  return Object.freeze({ pending: pendingMap, finalizedRegistrationIds: finalized });
}

export type CivicEvidenceSealPort = Readonly<{
  seal(kind: string, payload: unknown): Readonly<{ readonly evidenceId: string; readonly payloadSha256: string }>;
}>;

export type CommitmentRegistrationSuccess = Readonly<{
  readonly ok: true;
  readonly commitmentNode: CegCommitmentNode;
  readonly createsEdge: CegCreatesEdge;
  readonly bindsEdge: CegBindsEdge;
  readonly nodeStore: CegNodeStore;
  readonly edgeStore: CegEdgeStore;
  readonly commitmentDigest: string;
  readonly eventPayload: CommitmentRegisteredPayloadV1;
  readonly evidencePayload: CommitmentRegistrationEvidenceV1;
  readonly civicRecord: CivicCommitmentRecordV1;
}>;

export type ProposeCommitmentRegistrationResult =
  | Readonly<{ readonly ok: true; readonly pending: PendingCommitmentRegistration; readonly store: CommitmentRegistrationStore }>
  | CommitmentRegistrationRefusal;

export function proposeCommitmentRegistration(
  store: CommitmentRegistrationStore,
  curatorId: string,
  draft: CommitmentRegistrationDraft,
): ProposeCommitmentRegistrationResult {
  if (store.finalizedRegistrationIds.has(draft.registrationId) || store.pending.has(draft.registrationId)) {
    return { ok: false, code: 'DUPLICATE_REGISTRATION', detail: draft.registrationId };
  }
  const pending = Object.freeze({
    registrationId: draft.registrationId,
    proposedBy: curatorId,
    approvedBy: null,
    status: 'PENDING_REVIEW' as const,
    draft,
  });
  const nextPending = new Map(store.pending);
  nextPending.set(draft.registrationId, pending);
  return Object.freeze({
    ok: true,
    pending,
    store: createCommitmentRegistrationStore([...nextPending.values()], [...store.finalizedRegistrationIds]),
  });
}

function refusalFromValidation(
  code: CommitmentRegistrationRefusalCode,
  detail: string,
  issues?: CommitmentRegistrationRefusal['issues'],
): CommitmentRegistrationRefusal {
  if (issues === undefined) {
    return Object.freeze({ ok: false, code, detail });
  }
  return Object.freeze({ ok: false, code, detail, issues });
}

export function validateCommitmentRegistrationDraft(
  draft: CommitmentRegistrationDraft,
  nodeStore: CegNodeStore,
  snapshotLookup: CivicSnapshotLookupPort,
): CommitmentRegistrationRefusal | null {
  try {
    assertPredicateCatalogVersion(draft.predicateCatalogVersion);
  } catch (error) {
    return refusalFromValidation(
      'CATALOG_VERSION_UNSUPPORTED',
      error instanceof Error ? error.message : String(error),
    );
  }

  const political = collectPoliticalDataFieldViolations(draft);
  if (political.length > 0) {
    const code = political.some((i) => i.code === 'NATURAL_PERSON_SUBJECT_FIELD')
      ? 'NATURAL_PERSON_FIELD'
      : 'POLITICAL_DATA_FIELD';
    return refusalFromValidation(code, 'denylisted fields on registration draft', political);
  }

  const subject = nodeStore.nodes.get(draft.subjectNodeId);
  if (!subject || subject.kind !== 'SUBJECT') {
    return refusalFromValidation('SUBJECT_NOT_FOUND', draft.subjectNodeId);
  }
  const subjectValidation = validateCegSubjectNode(subject);
  if (!subjectValidation.ok) {
    return refusalFromValidation('NODE_VALIDATION_FAILED', 'subject node invalid', subjectValidation.issues);
  }
  try {
    const institutional: CipInstitutionalSubject = {
      subjectId: subject.nodeId as never,
      kind: subject.subjectType,
      displayName: subject.displayLabel,
    };
    assertInstitutionalSubject(institutional);
  } catch (error) {
    return refusalFromValidation(
      'SUBJECT_NOT_INSTITUTIONAL',
      error instanceof Error ? error.message : String(error),
    );
  }

  const instrument = nodeStore.nodes.get(draft.instrumentNodeId);
  if (!instrument || instrument.kind !== 'INSTRUMENT') {
    return refusalFromValidation('INSTRUMENT_NOT_FOUND', draft.instrumentNodeId);
  }

  const predicate = resolvePredicateDefinition({
    predicateId: draft.predicateId,
    schemaVersion: draft.predicateSchemaVersion,
  });
  if (!predicate) {
    return refusalFromValidation('PREDICATE_UNKNOWN', `${draft.predicateId}@${draft.predicateSchemaVersion}`);
  }

  const unit = resolveCommitmentUnit({ unitId: draft.unitId, dimension: draft.unitDimension });
  if (!unit) {
    return refusalFromValidation('PREDICATE_UNIT_MISMATCH', `${draft.unitId}/${draft.unitDimension}`);
  }
  if (!predicate.requiredTargetUnitDimensions.includes(unit.dimension)) {
    return refusalFromValidation(
      'PREDICATE_UNIT_MISMATCH',
      `predicate requires ${predicate.requiredTargetUnitDimensions.join(',')}`,
    );
  }

  if (draft.targetValueMinor < 0n) {
    return refusalFromValidation('INVALID_TARGET_VALUE', 'target must be non-negative integer');
  }
  if (predicate.requiresDeadline && draft.deadline.length === 0) {
    return refusalFromValidation('MISSING_DEADLINE', 'deadline required for predicate');
  }
  if (predicate.requiresScope && draft.scope.trim().length === 0) {
    return refusalFromValidation('MISSING_SCOPE', 'scope required for predicate');
  }

  if (draft.byteSpanRefs.length === 0) {
    return refusalFromValidation('BYTE_SPAN_ISSUE', 'commitment requires at least one byte span');
  }

  for (const span of draft.byteSpanRefs) {
    const sliceIssues = validateCommitmentByteSpans([span], snapshotLookup);
    if (sliceIssues.length > 0) {
      return refusalFromValidation('BYTE_SPAN_ISSUE', 'byte span check failed', sliceIssues);
    }
  }

  return null;
}

export type ApproveCommitmentRegistrationResult =
  | CommitmentRegistrationSuccess
  | CommitmentRegistrationRefusal;

export function approveCommitmentRegistration(args: {
  readonly store: CommitmentRegistrationStore;
  readonly registrationId: string;
  readonly reviewerId: string;
  readonly nodeStore: CegNodeStore;
  readonly edgeStore: CegEdgeStore;
  readonly snapshotLookup: CivicSnapshotLookupPort;
  readonly evidence: CivicEvidenceSealPort;
  readonly registeredAtUtc: UtcInstant;
}): ApproveCommitmentRegistrationResult & { readonly store: CommitmentRegistrationStore } {
  const pending = args.store.pending.get(args.registrationId);
  if (!pending) {
    return { ok: false, code: 'PENDING_NOT_FOUND', detail: args.registrationId, store: args.store };
  }
  if (pending.approvedBy !== null) {
    return { ok: false, code: 'PENDING_ALREADY_FINALIZED', detail: args.registrationId, store: args.store };
  }
  if (pending.proposedBy === args.reviewerId) {
    return { ok: false, code: 'SELF_REVIEW', detail: 'two-person review requires distinct curator and reviewer', store: args.store };
  }

  const refusal = validateCommitmentRegistrationDraft(pending.draft, args.nodeStore, args.snapshotLookup);
  if (refusal) {
    return { ...refusal, store: args.store };
  }

  const draft = pending.draft;
  if (args.nodeStore.nodes.has(draft.commitmentId)) {
    return {
      ok: false,
      code: 'DUPLICATE_COMMITMENT_NODE',
      detail: draft.commitmentId,
      store: args.store,
    };
  }
  const commitmentNode = Object.freeze({
    nodeId: draft.commitmentId,
    kind: 'COMMITMENT' as const,
    commitmentRef: draft.commitmentRef,
    subjectNodeId: draft.subjectNodeId,
    instrumentNodeId: draft.instrumentNodeId,
    predicate: Object.freeze({
      predicateId: draft.predicateId,
      schemaVersion: draft.predicateSchemaVersion,
    }),
    unit: Object.freeze({ unitId: draft.unitId, dimension: draft.unitDimension }),
    targetValueMinor: draft.targetValueMinor,
    deadline: draft.deadline,
    scope: draft.scope,
    byteSpanRefs: draft.byteSpanRefs,
    description: draft.description,
    legalReviewState: 'RESEARCH_REQUIRED' as const,
    validTime: draft.validTime,
    knowableAt: draft.knowableAt,
    recordedAt: draft.recordedAt,
    version: asCegVersion(0),
  }) satisfies CegCommitmentNode;

  const commitmentDigest = civicCommitmentDigest({
    commitmentRef: draft.commitmentRef,
    subjectNodeId: draft.subjectNodeId,
    instrumentNodeId: draft.instrumentNodeId,
    predicateId: draft.predicateId,
    predicateSchemaVersion: draft.predicateSchemaVersion,
    unitId: draft.unitId,
    unitDimension: draft.unitDimension,
    targetValueMinor: draft.targetValueMinor,
    deadlineUtc: draft.deadline as string,
    scope: draft.scope,
    byteSpans: draft.byteSpanRefs,
  });

  const civicRecord: CivicCommitmentRecordV1 = Object.freeze({
    schemaVersion: 'cip.commitment.v1',
    commitmentId: draft.commitmentId,
    commitmentRef: draft.commitmentRef,
    subjectNodeId: draft.subjectNodeId,
    instrumentNodeId: draft.instrumentNodeId,
    predicateId: draft.predicateId,
    predicateSchemaVersion: draft.predicateSchemaVersion,
    unitId: draft.unitId,
    unitDimension: draft.unitDimension,
    targetValueMinor: draft.targetValueMinor.toString(),
    deadlineUtc: draft.deadline as string,
    scope: draft.scope,
    byteSpans: draft.byteSpanRefs.map((span) =>
      Object.freeze({
        snapshotId: span.snapshotId,
        offset: span.offset.toString(),
        length: span.length.toString(),
        contentSha256: span.contentSha256,
      }),
    ),
    registeredAtUtc: args.registeredAtUtc as string,
    legalReviewState: 'RESEARCH_REQUIRED',
  });

  const recordDigest = digestCivicCommitment(civicRecord);
  if (recordDigest !== commitmentDigest) {
    throw new Error('commitment digest mismatch between wire record and node encoding');
  }

  const instrument = args.nodeStore.nodes.get(draft.instrumentNodeId) as CegInstrumentNode;
  const subject = args.nodeStore.nodes.get(draft.subjectNodeId) as CegSubjectNode;

  const createsEdge: CegCreatesEdge = Object.freeze({
    edgeId: `${draft.commitmentId}:creates`,
    kind: 'CREATES',
    fromNodeId: instrument.nodeId,
    toNodeId: commitmentNode.nodeId,
    validTime: draft.validTime,
    knowableAt: draft.knowableAt,
    recordedAt: draft.recordedAt,
    version: asCegVersion(0),
  });
  const bindsEdge: CegBindsEdge = Object.freeze({
    edgeId: `${draft.commitmentId}:binds`,
    kind: 'BINDS',
    fromNodeId: commitmentNode.nodeId,
    toNodeId: subject.nodeId,
    validTime: draft.validTime,
    knowableAt: draft.knowableAt,
    recordedAt: draft.recordedAt,
    version: asCegVersion(0),
  });

  const nextNodes = new Map(args.nodeStore.nodes);
  nextNodes.set(commitmentNode.nodeId, commitmentNode);
  const nextEdges = new Map(args.edgeStore.edges);
  nextEdges.set(createsEdge.edgeId, createsEdge);
  nextEdges.set(bindsEdge.edgeId, bindsEdge);

  const eventPayload: CommitmentRegisteredPayloadV1 = Object.freeze({
    commitmentId: draft.commitmentId,
    claimId: CIP_WAVE4_UNLINKED_CLAIM_ID,
    commitmentDigest,
    registeredAtUtc: args.registeredAtUtc,
    legalReviewState: 'RESEARCH_REQUIRED',
  });

  const evidencePayload: CommitmentRegistrationEvidenceV1 = Object.freeze({
    schemaVersion: 'cip.commitment_registration_evidence.v1',
    commitmentId: draft.commitmentId,
    commitmentDigest,
    curatorId: pending.proposedBy,
    reviewerId: args.reviewerId,
    predicateCatalogVersion: CIP_PREDICATE_CATALOG_VERSION,
    inputDigests: Object.freeze([commitmentDigest]),
    legalReviewState: 'RESEARCH_REQUIRED',
  });

  args.evidence.seal('CIP_COMMITMENT_REGISTRATION_EVIDENCE', evidencePayload);

  const nextPending = new Map(args.store.pending);
  nextPending.delete(args.registrationId);
  const finalized = new Set(args.store.finalizedRegistrationIds);
  finalized.add(args.registrationId);

  return Object.freeze({
    ok: true,
    commitmentNode,
    createsEdge,
    bindsEdge,
    nodeStore: createCegNodeStore([...nextNodes.values()]),
    edgeStore: createCegEdgeStore([...nextEdges.values()]),
    commitmentDigest,
    eventPayload,
    evidencePayload,
    civicRecord,
    store: createCommitmentRegistrationStore([...nextPending.values()], [...finalized]),
  });
}

export function commitmentRegistrationReplayDigest(
  draft: CommitmentRegistrationDraft,
  registeredAtUtc: UtcInstant,
): string {
  return civicCommitmentDigest({
    commitmentRef: draft.commitmentRef,
    subjectNodeId: draft.subjectNodeId,
    instrumentNodeId: draft.instrumentNodeId,
    predicateId: draft.predicateId,
    predicateSchemaVersion: draft.predicateSchemaVersion,
    unitId: draft.unitId,
    unitDimension: draft.unitDimension,
    targetValueMinor: draft.targetValueMinor,
    deadlineUtc: draft.deadline as string,
    scope: draft.scope,
    byteSpans: draft.byteSpanRefs,
  });
}
