import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { validateCivicEventPayload } from '../../events/schema-validate.ts';
import { createCegEdgeStore, type CegConcernsEdge, type CegEvidencesEdge } from '../edges.ts';
import { createCegNodeStore, type CegCommitmentNode, type CegEvidenceNode, type CegEventNode, type CegSubjectNode } from '../nodes.ts';
import { validateCegNode } from '../validate.ts';
import {
  asKnown,
  CIP_CONDUCT_EVENT_KIND_CATALOGUE_VERSION,
  conductLinksForCommitment,
  createCivicCuratorStore,
  registerCivicCurator,
  registerConductEvent,
  registerConductLink,
  replayConductRegistration,
  type ConductGraphState,
  type ConductRegistrationSink,
  type RegisterConductLinkInput,
} from './index.ts';

const T0 = asUtcInstant('2026-01-01T00:00:00Z');
const T1 = asUtcInstant('2026-01-02T00:00:00Z');
const T2 = asUtcInstant('2026-01-03T00:00:00Z');
const T3 = asUtcInstant('2026-01-04T00:00:00Z');
const DIGEST = 'a'.repeat(64);
const SNAPSHOT_BYTES = new Map<string, bigint>([[DIGEST, 5000n]]);

function subjectNode(): CegSubjectNode {
  return Object.freeze({
    nodeId: 'subject-parliament',
    kind: 'SUBJECT',
    subjectType: 'INSTITUTION',
    institutionRef: 'institution:gb-parliament',
    displayLabel: 'UK Parliament',
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
  });
}

function commitmentNode(): CegCommitmentNode {
  return Object.freeze({
    nodeId: 'commit-budget-cap',
    kind: 'COMMITMENT',
    commitmentRef: 'commitment:budget-cap-2026',
    subjectNodeId: 'subject-treasury',
    instrumentNodeId: 'instrument-budget-2026',
    predicate: Object.freeze({ predicateId: 'cip.predicate.budget_cap/v1', schemaVersion: '1' }),
    unit: Object.freeze({ unitId: 'gbp_minor', dimension: 'money' }),
    targetValueMinor: 0n,
    deadline: T2,
    scope: 'department:treasury',
    byteSpanRefs: Object.freeze([
      Object.freeze({
        snapshotId: 'civic.snap.fixture.001',
        offset: 10n,
        length: 40n,
        contentSha256: DIGEST,
      }),
    ]),
    description: 'Statutory departmental expenditure cap',
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
  });
}

function evidenceNode(): CegEvidenceNode {
  return Object.freeze({
    nodeId: 'evidence-snapshot-1',
    kind: 'EVIDENCE',
    snapshotDigest: DIGEST,
    sourceId: 'source:hansard',
    licenceId: 'licence:ogl-uk',
    byteSpanRefs: Object.freeze([Object.freeze({ offset: 10n, length: 40n })]),
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
  });
}

function conductEvent(overrides: Partial<CegEventNode> = {}): CegEventNode {
  return Object.freeze({
    nodeId: 'event-enact-1',
    kind: 'EVENT',
    eventKindCatalogueVersion: CIP_CONDUCT_EVENT_KIND_CATALOGUE_VERSION,
    eventKind: 'ENACTMENT',
    eventRef: 'official:enactment:2026-001',
    summary: 'Appropriation Act published in official record',
    subjectNodeId: 'subject-parliament',
    eventTime: T0,
    snapshotDigest: DIGEST,
    byteSpanRefs: Object.freeze([Object.freeze({ offset: 100n, length: 200n })]),
    validTime: T0,
    knowableAt: T0,
    recordedAt: T2,
    version: 0n,
    ...overrides,
  });
}

function memorySink(): ConductRegistrationSink & {
  readonly domainEvents: unknown[];
  readonly sealed: unknown[];
} {
  const domainEvents: unknown[] = [];
  const sealed: unknown[] = [];
  return {
    domainEvents,
    sealed,
    appendDomainEvent(event) {
      domainEvents.push(event);
    },
    sealEvidence(_kind, payload) {
      sealed.push(payload);
      return { evidenceId: `evidence-${sealed.length}` };
    },
  };
}

function baseGraph(): ConductGraphState {
  return {
    nodes: createCegNodeStore([subjectNode(), commitmentNode(), evidenceNode()]),
    edges: createCegEdgeStore(),
  };
}

function curatorStore() {
  const empty = createCivicCuratorStore();
  return registerCivicCurator(empty, {
    curatorId: 'curator-alpha',
    primaryReviewerId: 'reviewer-1',
    secondaryReviewerId: 'reviewer-2',
    registeredAt: T1,
  }).store;
}

describe('CIP Wave 4 conduct events and links', () => {
  it('rejects evaluation and fulfilment fields on conduct events', () => {
    const bad = validateCegNode(
      conductEvent({
        ...({ fulfilment: true } as unknown as Partial<CegEventNode>),
      }),
      { snapshotByteLengths: SNAPSHOT_BYTES },
    );
    assert.equal(bad.ok, false);
    if (bad.ok) throw new Error('expected failure');
    assert.ok(bad.issues.some((issue) => issue.code === 'EVALUATION_FIELD'));
  });

  it('requires byte spans within anchored snapshot size', () => {
    const bad = validateCegNode(
      conductEvent({
        byteSpanRefs: Object.freeze([Object.freeze({ offset: 4900n, length: 200n })]),
      }),
      { snapshotByteLengths: SNAPSHOT_BYTES },
    );
    assert.equal(bad.ok, false);
    if (bad.ok) throw new Error('expected failure');
    assert.ok(bad.issues.some((issue) => issue.code === 'SPAN_EXCEEDS_SNAPSHOT'));
  });

  it('registers conduct events and CONCERNS links with curator review artefacts', () => {
    const sink = memorySink();
    const eventInput = { ...conductEvent(), curatorId: 'curator-alpha' };
    const afterEvent = registerConductEvent({
      graph: baseGraph(),
      curators: curatorStore(),
      snapshotByteLengths: SNAPSHOT_BYTES,
      input: eventInput,
      occurredAt: T2,
      sink,
    });
    assert.equal(afterEvent.domainEvents.length, 1);
    assert.equal(afterEvent.evidenceSeals.length, 1);
    validateCivicEventPayload(
      'ConductEventRecorded',
      (afterEvent.domainEvents[0] as { payload: unknown }).payload,
    );

    const concern: CegConcernsEdge = Object.freeze({
      edgeId: 'link-event-commit-1',
      kind: 'CONCERNS',
      fromNodeId: 'event-enact-1',
      toNodeId: 'commit-budget-cap',
      curatorId: 'curator-alpha',
      justification: Object.freeze({
        snapshotDigest: DIGEST,
        byteSpanRefs: Object.freeze([Object.freeze({ offset: 120n, length: 80n })]),
      }),
      validTime: T0,
      knowableAt: T0,
      recordedAt: T2,
      version: 0n,
    });

    const afterLink = registerConductLink({
      graph: afterEvent.graph,
      curators: curatorStore(),
      snapshotByteLengths: SNAPSHOT_BYTES,
      input: { ...concern, occurredAt: T2 },
      sink,
    });
    assert.equal(afterLink.domainEvents.length, 1);
    validateCivicEventPayload(
      'ConductLinkRecorded',
      (afterLink.domainEvents[0] as { payload: unknown }).payload,
    );

    const evidences: CegEvidencesEdge = Object.freeze({
      edgeId: 'link-evidence-event-1',
      kind: 'EVIDENCES',
      fromNodeId: 'evidence-snapshot-1',
      toNodeId: 'event-enact-1',
      curatorId: 'curator-alpha',
      justification: Object.freeze({
        snapshotDigest: DIGEST,
        byteSpanRefs: Object.freeze([Object.freeze({ offset: 10n, length: 40n })]),
      }),
      validTime: T0,
      knowableAt: T0,
      recordedAt: T2,
      version: 0n,
    });
    registerConductLink({
      graph: afterLink.graph,
      curators: curatorStore(),
      snapshotByteLengths: SNAPSHOT_BYTES,
      input: { ...evidences, occurredAt: T2 },
      sink,
    });
  });

  it('asKnown only exposes links recorded on or before the as-of instant', () => {
    const sink = memorySink();
    const graph = baseGraph();
    const curators = curatorStore();
    const early = registerConductEvent({
      graph,
      curators,
      snapshotByteLengths: SNAPSHOT_BYTES,
      input: { ...conductEvent({ recordedAt: T2 }), curatorId: 'curator-alpha' },
      occurredAt: T2,
      sink,
    }).graph;

    const lateConcern: CegConcernsEdge = Object.freeze({
      edgeId: 'link-late',
      kind: 'CONCERNS',
      fromNodeId: 'event-enact-1',
      toNodeId: 'commit-budget-cap',
      curatorId: 'curator-alpha',
      justification: Object.freeze({
        snapshotDigest: DIGEST,
        byteSpanRefs: Object.freeze([Object.freeze({ offset: 1n, length: 2n })]),
      }),
      validTime: T0,
      knowableAt: T0,
      recordedAt: T3,
      version: 0n,
    });
    const full = registerConductLink({
      graph: early,
      curators,
      snapshotByteLengths: SNAPSHOT_BYTES,
      input: { ...lateConcern, occurredAt: T3 },
      sink,
    }).graph;

    const atT2 = asKnown(full, T2);
    assert.equal(atT2.edges.edges.size, 0);
    const atT3 = asKnown(full, T3);
    assert.equal(atT3.edges.edges.size, 1);
    const links = conductLinksForCommitment({ nodes: atT3.nodes, edges: atT3.edges }, 'commit-budget-cap', T3);
    assert.equal(links.length, 1);
    assert.equal(links[0]?.kind, 'CONCERNS');
  });

  it('replay produces an identical graph', () => {
    const sinkA = memorySink();
    const sinkB = memorySink();
    const curators = curatorStore();
    const linkInput: RegisterConductLinkInput = Object.freeze({
      edgeId: 'link-event-commit-1',
      kind: 'CONCERNS',
      fromNodeId: 'event-enact-1',
      toNodeId: 'commit-budget-cap',
      curatorId: 'curator-alpha',
      justification: Object.freeze({
        snapshotDigest: DIGEST,
        byteSpanRefs: Object.freeze([Object.freeze({ offset: 120n, length: 80n })]),
      }),
      validTime: T0,
      knowableAt: T0,
      recordedAt: T2,
      version: 0n,
      occurredAt: T2,
    });
    const steps = [
      {
        type: 'event' as const,
        occurredAt: T2,
        input: { ...conductEvent(), curatorId: 'curator-alpha' },
      },
      {
        type: 'link' as const,
        input: linkInput,
      },
    ];
    const seed = baseGraph();
    const manual = registerConductLink({
      graph: registerConductEvent({
        graph: seed,
        curators,
        snapshotByteLengths: SNAPSHOT_BYTES,
        input: { ...conductEvent(), curatorId: 'curator-alpha' },
        occurredAt: T2,
        sink: sinkA,
      }).graph,
      curators,
      snapshotByteLengths: SNAPSHOT_BYTES,
      input: linkInput,
      sink: sinkA,
    }).graph;
    const g1 = replayConductRegistration(steps, curators, SNAPSHOT_BYTES, sinkB, seed);
    const g2 = replayConductRegistration(steps, curators, SNAPSHOT_BYTES, sinkA, seed);
    assert.deepEqual(
      [...manual.nodes.nodes.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      [...g1.nodes.nodes.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    );
    assert.deepEqual(
      [...manual.edges.edges.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      [...g1.edges.edges.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    );
    assert.deepEqual(
      [...g1.nodes.nodes.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      [...g2.nodes.nodes.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    );
    assert.deepEqual(
      [...g1.edges.edges.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      [...g2.edges.edges.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    );
  });

  it('rejects duplicate curator reviewers at registration', () => {
    assert.throws(() =>
      registerCivicCurator(createCivicCuratorStore(), {
        curatorId: 'bad',
        primaryReviewerId: 'same',
        secondaryReviewerId: 'same',
        registeredAt: T1,
      }),
    );
  });
});