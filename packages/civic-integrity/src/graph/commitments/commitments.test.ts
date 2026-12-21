import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { createInMemoryCivicSnapshotLookup } from '../../sources/in-memory.ts';
import type { CivicEvidenceSnapshotRecord } from '../../sources/types.ts';
import { createCegEdgeStore } from '../edges.ts';
import type { CegInstrumentNode, CegSubjectNode } from '../nodes.ts';
import { createCegNodeStore } from '../nodes.ts';
import { CIP_PREDICATE_CATALOG_VERSION } from '../predicates/catalog.ts';
import { civicSnapshotSliceSha256 } from './byte-span.ts';
import {
  approveCommitmentRegistration,
  commitmentRegistrationReplayDigest,
  createCommitmentRegistrationStore,
  proposeCommitmentRegistration,
  validateCommitmentRegistrationDraft,
  type CommitmentRegistrationDraft,
  type CivicEvidenceSealPort,
} from './register.ts';

const T0 = asUtcInstant('2026-01-01T00:00:00Z');
const T1 = asUtcInstant('2026-01-02T00:00:00Z');
const T2 = asUtcInstant('2026-06-30T23:59:59Z');
const REG_AT = asUtcInstant('2026-03-01T12:00:00Z');

const OFFICIAL_TEXT = new TextEncoder().encode(
  'The authority shall allocate 5000000 minor units to programme rural broadband by 2026-06-30.',
);

function snapshot(overrides: Partial<CivicEvidenceSnapshotRecord> = {}): CivicEvidenceSnapshotRecord {
  return Object.freeze({
    snapshotId: 'civic.snap.budget.2026',
    sourceId: 'civic.src.parliament.budget',
    snapshotDigest: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
    content: OFFICIAL_TEXT,
    quarantined: false,
    quarantineReasonCode: null,
    anchored: true,
    anchoredAtUtc: '2026-02-01T00:00:00Z',
    ...overrides,
  });
}

function subjectNode(): CegSubjectNode {
  return Object.freeze({
    nodeId: 'ceg.subject.uk-regulator',
    kind: 'SUBJECT',
    subjectType: 'PUBLIC_AUTHORITY',
    institutionRef: 'institution:uk-regulator',
    displayLabel: 'UK Example Regulator',
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
  });
}

function instrumentNode(): CegInstrumentNode {
  return Object.freeze({
    nodeId: 'ceg.instrument.budget-2026',
    kind: 'INSTRUMENT',
    instrumentKind: 'BUDGET',
    instrumentRef: 'instrument:budget-2026',
    title: 'Annual Budget 2026',
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
  });
}

function spanDigest(offset: number, length: number): string {
  return civicSnapshotSliceSha256(OFFICIAL_TEXT.subarray(offset, offset + length));
}

function baseDraft(overrides: Partial<CommitmentRegistrationDraft> = {}): CommitmentRegistrationDraft {
  return Object.freeze({
    registrationId: 'cip.reg.budget-allocation.001',
    commitmentId: 'ceg.commit.budget-allocation.001',
    commitmentRef: 'commitment:budget-allocation-2026',
    subjectNodeId: 'ceg.subject.uk-regulator',
    instrumentNodeId: 'ceg.instrument.budget-2026',
    predicateId: 'cip.predicate.allocate_amount_by_date.v1',
    predicateSchemaVersion: '1',
    predicateCatalogVersion: CIP_PREDICATE_CATALOG_VERSION,
    unitId: 'cip.unit.currency_minor.v1',
    unitDimension: 'MONETARY_MINOR',
    targetValueMinor: 5_000_000n,
    deadline: T2,
    scope: 'programme:rural-broadband',
    byteSpanRefs: Object.freeze([
      Object.freeze({
        snapshotId: 'civic.snap.budget.2026',
        offset: 0n,
        length: 15n,
        contentSha256: spanDigest(0, 15),
      }),
    ]),
    description: 'Allocate budget to rural broadband programme by end of H1 2026.',
    validTime: T0,
    knowableAt: T1,
    recordedAt: T1,
    ...overrides,
  });
}

function fixtures() {
  const nodeStore = createCegNodeStore([subjectNode(), instrumentNode()]);
  const edgeStore = createCegEdgeStore();
  const snapshotLookup = createInMemoryCivicSnapshotLookup([snapshot()]);
  const sealed: unknown[] = [];
  const evidence: CivicEvidenceSealPort = Object.freeze({
    seal(kind, payload) {
      sealed.push({ kind, payload });
      return Object.freeze({ evidenceId: 'evidence-fixture-1', payloadSha256: 'd'.repeat(64) });
    },
  });
  return { nodeStore, edgeStore, snapshotLookup, evidence, sealed };
}

describe('CIP Wave 4 — institutional commitment registration', () => {
  it('rejects a commitment whose span contentSha256 does not match the snapshot slice', () => {
    const { nodeStore, snapshotLookup } = fixtures();
    const draft = baseDraft({
      byteSpanRefs: Object.freeze([
        Object.freeze({
          snapshotId: 'civic.snap.budget.2026',
          offset: 0n,
          length: 10n,
          contentSha256: '0'.repeat(64),
        }),
      ]),
    });
    const refusal = validateCommitmentRegistrationDraft(draft, nodeStore, snapshotLookup);
    assert.equal(refusal?.ok, false);
    if (!refusal || refusal.ok) throw new Error('expected refusal');
    assert.equal(refusal.code, 'BYTE_SPAN_ISSUE');
  });

  it('rejects a commitment citing a quarantined snapshot', () => {
    const quarantinedLookup = createInMemoryCivicSnapshotLookup([
      snapshot({ quarantined: true, quarantineReasonCode: 'PERSONAL_DATA_DETECTED' }),
    ]);
    const draft = baseDraft();
    const refusal = validateCommitmentRegistrationDraft(draft, createCegNodeStore([subjectNode(), instrumentNode()]), quarantinedLookup);
    assert.equal(refusal?.code, 'BYTE_SPAN_ISSUE');
  });

  it('rejects a commitment about a natural person via denylisted draft fields', () => {
    const { nodeStore, snapshotLookup } = fixtures();
    const draft = Object.freeze({
      ...baseDraft(),
      ...({ personId: 'person-123' } as Record<string, unknown>),
    }) as CommitmentRegistrationDraft;
    const refusal = validateCommitmentRegistrationDraft(draft, nodeStore, snapshotLookup);
    assert.equal(refusal?.code, 'NATURAL_PERSON_FIELD');
  });

  it('rejects unknown predicate catalogue versions', () => {
    const { nodeStore, snapshotLookup } = fixtures();
    const draft = baseDraft({ predicateCatalogVersion: 'cip.predicate.catalog.v99' });
    const refusal = validateCommitmentRegistrationDraft(draft, nodeStore, snapshotLookup);
    assert.equal(refusal?.code, 'CATALOG_VERSION_UNSUPPORTED');
  });

  it('registers a commitment after two-person review with replayable digest', () => {
    const { nodeStore, edgeStore, snapshotLookup, evidence, sealed } = fixtures();
    let regStore = createCommitmentRegistrationStore();
    const draft = baseDraft();

    const proposed = proposeCommitmentRegistration(regStore, 'curator.alice', draft);
    assert.equal(proposed.ok, true);
    if (!proposed.ok) throw new Error('propose failed');
    regStore = proposed.store;

    const digestBefore = commitmentRegistrationReplayDigest(draft, REG_AT);

    const approved = approveCommitmentRegistration({
      store: regStore,
      registrationId: draft.registrationId,
      reviewerId: 'curator.bob',
      nodeStore,
      edgeStore,
      snapshotLookup,
      evidence,
      registeredAtUtc: REG_AT,
    });
    assert.equal(approved.ok, true);
    if (!approved.ok) throw new Error('approve failed');

    assert.equal(approved.commitmentDigest, digestBefore);
    assert.equal(approved.commitmentDigest, commitmentRegistrationReplayDigest(draft, REG_AT));
    assert.equal(approved.nodeStore.nodes.has(draft.commitmentId), true);
    assert.equal(sealed.length, 1);
    assert.equal((sealed[0] as { kind: string }).kind, 'CIP_COMMITMENT_REGISTRATION_EVIDENCE');

    const selfReview = approveCommitmentRegistration({
      store: approved.store,
      registrationId: 'cip.reg.other',
      reviewerId: 'curator.alice',
      nodeStore: approved.nodeStore,
      edgeStore: approved.edgeStore,
      snapshotLookup,
      evidence,
      registeredAtUtc: REG_AT,
    });
    assert.equal(selfReview.ok, false);
    if (selfReview.ok) throw new Error('expected missing pending');
  });

  it('refuses approval when the commitment node id already exists in the graph', () => {
    const { nodeStore, edgeStore, snapshotLookup, evidence } = fixtures();
    const draft = baseDraft();
    let regStore = createCommitmentRegistrationStore();
    const proposed = proposeCommitmentRegistration(regStore, 'curator.alice', draft);
    if (!proposed.ok) throw new Error('propose failed');
    regStore = proposed.store;
    const first = approveCommitmentRegistration({
      store: regStore,
      registrationId: draft.registrationId,
      reviewerId: 'curator.bob',
      nodeStore,
      edgeStore,
      snapshotLookup,
      evidence,
      registeredAtUtc: REG_AT,
    });
    if (!first.ok) throw new Error('first approve failed');

    const secondRegistrationId = 'cip.reg.budget-allocation.002';
    const secondProposed = proposeCommitmentRegistration(
      createCommitmentRegistrationStore(),
      'curator.alice',
      baseDraft({ registrationId: secondRegistrationId }),
    );
    if (!secondProposed.ok) throw new Error('second propose failed');

    const duplicate = approveCommitmentRegistration({
      store: secondProposed.store,
      registrationId: secondRegistrationId,
      reviewerId: 'curator.bob',
      nodeStore: first.nodeStore,
      edgeStore: first.edgeStore,
      snapshotLookup,
      evidence,
      registeredAtUtc: REG_AT,
    });
    assert.equal(duplicate.ok, false);
    if (duplicate.ok) throw new Error('expected duplicate refusal');
    assert.equal(duplicate.code, 'DUPLICATE_COMMITMENT_NODE');
  });
});