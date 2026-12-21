import type { UtcInstant } from '@solstice/domain';

import type { CivicVersionedEvent } from '../../events/types.ts';
import { createCegEdgeStore, type CegConcernsEdge, type CegEdgeStore, type CegEvidencesEdge } from '../edges.ts';
import { createCegNodeStore, type CegEventNode, type CegNodeStore } from '../nodes.ts';
import type { CegGraphEndpointContext } from '../validate.ts';
import { validateCegEdge, validateCegNode } from '../validate.ts';
import { isRegisteredCurator, type CivicCuratorStore } from './curator.ts';
import { conductEventDigest, conductLinkDigest } from './digest.ts';
import type { CipConductEventEvidenceV1, CipConductLinkEvidenceV1 } from './evidence.ts';
import { assertCipConductEventKind } from './event-catalogue.ts';

export type ConductGraphState = {
  readonly nodes: CegNodeStore;
  readonly edges: CegEdgeStore;
};

export type ConductRegistrationSink = {
  readonly appendDomainEvent: (event: CivicVersionedEvent<string, number, unknown>) => void;
  readonly sealEvidence: (kind: string, payload: unknown) => { readonly evidenceId: string };
};

export type RegisterConductEventInput = CegEventNode & {
  readonly curatorId: string;
};

export type RegisterConductLinkInput = (CegEvidencesEdge | CegConcernsEdge) & {
  readonly occurredAt: UtcInstant;
};

export type ConductRegistrationArtifacts = {
  readonly graph: ConductGraphState;
  readonly domainEvents: readonly CivicVersionedEvent<string, number, unknown>[];
  readonly evidenceSeals: readonly { readonly kind: string; readonly evidenceId: string }[];
};

function nodeKinds(store: CegNodeStore): ReadonlyMap<string, CegEventNode['kind'] | 'SUBJECT' | 'COMMITMENT' | 'EVIDENCE' | 'INSTRUMENT' | 'CLAIM' | 'REBUTTAL'> {
  const map = new Map<string, CegEventNode['kind'] | 'SUBJECT' | 'COMMITMENT' | 'EVIDENCE' | 'INSTRUMENT' | 'CLAIM' | 'REBUTTAL'>();
  for (const [id, node] of store.nodes) {
    map.set(id, node.kind);
  }
  return map;
}

function graphContext(
  graph: ConductGraphState,
  snapshotByteLengths: ReadonlyMap<string, bigint>,
): CegGraphEndpointContext {
  return {
    snapshotByteLengths,
    nodeKindById: nodeKinds(graph.nodes),
  };
}

export function registerConductEvent(args: {
  readonly graph: ConductGraphState;
  readonly curators: CivicCuratorStore;
  readonly snapshotByteLengths: ReadonlyMap<string, bigint>;
  readonly input: RegisterConductEventInput;
  readonly occurredAt: UtcInstant;
  readonly sink: ConductRegistrationSink;
}): ConductRegistrationArtifacts {
  const { input, graph, curators, snapshotByteLengths, occurredAt, sink } = args;
  if (!isRegisteredCurator(curators, input.curatorId)) {
    throw new TypeError(`unregistered curator ${input.curatorId}`);
  }
  assertCipConductEventKind(input.eventKindCatalogueVersion, input.eventKind);
  if (graph.nodes.nodes.has(input.nodeId)) {
    throw new TypeError(`duplicate conduct event node ${input.nodeId}`);
  }
  const { curatorId, ...nodeFields } = input;
  void curatorId;
  const node = Object.freeze(nodeFields) as CegEventNode;
  const validation = validateCegNode(node, graphContext(graph, snapshotByteLengths));
  if (!validation.ok) {
    throw new TypeError(
      `conduct event validation failed: ${validation.issues.map((i) => i.code).join(',')}`,
    );
  }
  const subject = graph.nodes.nodes.get(node.subjectNodeId);
  if (!subject || subject.kind !== 'SUBJECT') {
    throw new TypeError(`conduct event subject ${node.subjectNodeId} must reference a SUBJECT node`);
  }

  const conductDigest = conductEventDigest(node);
  const nextNodes = new Map(graph.nodes.nodes);
  nextNodes.set(node.nodeId, node);
  const nextGraph: ConductGraphState = {
    nodes: createCegNodeStore([...nextNodes.values()]),
    edges: graph.edges,
  };

  const domainEvents: CivicVersionedEvent<string, number, unknown>[] = [];
  const evidenceSeals: { kind: string; evidenceId: string }[] = [];

  const payload = {
    eventNodeId: node.nodeId,
    eventRef: node.eventRef,
    eventKind: node.eventKind,
    eventKindCatalogueVersion: node.eventKindCatalogueVersion,
    subjectNodeId: node.subjectNodeId,
    snapshotDigest: node.snapshotDigest,
    conductDigest,
    curatorId: input.curatorId,
    recordedAtUtc: node.recordedAt,
    legalReviewState: 'RESEARCH_REQUIRED' as const,
  };
  const domainEvent: CivicVersionedEvent<'ConductEventRecorded', 1, typeof payload> = {
    eventType: 'ConductEventRecorded',
    schemaVersion: 1,
    occurredAt,
    payload,
  };
  sink.appendDomainEvent(domainEvent);
  domainEvents.push(domainEvent);

  const evidencePayload: CipConductEventEvidenceV1 = {
    schemaVersion: 'cip.conduct_event_evidence.v1',
    eventNodeId: node.nodeId,
    eventRef: node.eventRef,
    eventKind: node.eventKind,
    eventKindCatalogueVersion: node.eventKindCatalogueVersion,
    subjectNodeId: node.subjectNodeId,
    snapshotDigest: node.snapshotDigest,
    conductDigest,
    curatorId: input.curatorId,
    legalReviewState: 'RESEARCH_REQUIRED',
  };
  const seal = sink.sealEvidence('CIP_CONDUCT_EVENT_EVIDENCE', evidencePayload);
  evidenceSeals.push({ kind: 'CIP_CONDUCT_EVENT_EVIDENCE', evidenceId: seal.evidenceId });

  return Object.freeze({ graph: nextGraph, domainEvents, evidenceSeals });
}

export function registerConductLink(args: {
  readonly graph: ConductGraphState;
  readonly curators: CivicCuratorStore;
  readonly snapshotByteLengths: ReadonlyMap<string, bigint>;
  readonly input: RegisterConductLinkInput;
  readonly sink: ConductRegistrationSink;
}): ConductRegistrationArtifacts {
  const { input, graph, curators, snapshotByteLengths, sink } = args;
  if (!isRegisteredCurator(curators, input.curatorId)) {
    throw new TypeError(`unregistered curator ${input.curatorId}`);
  }
  if (graph.edges.edges.has(input.edgeId)) {
    throw new TypeError(`duplicate conduct link ${input.edgeId}`);
  }
  const validation = validateCegEdge(input, graphContext(graph, snapshotByteLengths));
  if (!validation.ok) {
    throw new TypeError(
      `conduct link validation failed: ${validation.issues.map((i) => i.code).join(',')}`,
    );
  }

  const linkDigest = conductLinkDigest(input);
  const nextEdges = new Map(graph.edges.edges);
  nextEdges.set(input.edgeId, input);
  const nextGraph: ConductGraphState = {
    nodes: graph.nodes,
    edges: createCegEdgeStore([...nextEdges.values()]),
  };

  const domainEvents: CivicVersionedEvent<string, number, unknown>[] = [];
  const evidenceSeals: { kind: string; evidenceId: string }[] = [];

  const payload = {
    edgeId: input.edgeId,
    edgeKind: input.kind,
    fromNodeId: input.fromNodeId,
    toNodeId: input.toNodeId,
    linkDigest,
    curatorId: input.curatorId,
    recordedAtUtc: input.recordedAt,
    legalReviewState: 'RESEARCH_REQUIRED' as const,
  };
  const domainEvent: CivicVersionedEvent<'ConductLinkRecorded', 1, typeof payload> = {
    eventType: 'ConductLinkRecorded',
    schemaVersion: 1,
    occurredAt: input.occurredAt,
    payload,
  };
  sink.appendDomainEvent(domainEvent);
  domainEvents.push(domainEvent);

  const evidencePayload: CipConductLinkEvidenceV1 = {
    schemaVersion: 'cip.conduct_link_evidence.v1',
    edgeId: input.edgeId,
    edgeKind: input.kind,
    fromNodeId: input.fromNodeId,
    toNodeId: input.toNodeId,
    linkDigest,
    curatorId: input.curatorId,
    legalReviewState: 'RESEARCH_REQUIRED',
  };
  const seal = sink.sealEvidence('CIP_CONDUCT_LINK_EVIDENCE', evidencePayload);
  evidenceSeals.push({ kind: 'CIP_CONDUCT_LINK_EVIDENCE', evidenceId: seal.evidenceId });

  return Object.freeze({ graph: nextGraph, domainEvents, evidenceSeals });
}

export function replayConductRegistration(
  ordered: readonly (
    | { readonly type: 'event'; readonly input: RegisterConductEventInput; readonly occurredAt: UtcInstant }
    | { readonly type: 'link'; readonly input: RegisterConductLinkInput }
  )[],
  curators: CivicCuratorStore,
  snapshotByteLengths: ReadonlyMap<string, bigint>,
  sink: ConductRegistrationSink,
  initial: ConductGraphState = {
    nodes: createCegNodeStore(),
    edges: createCegEdgeStore(),
  },
): ConductGraphState {
  let graph: ConductGraphState = initial;
  for (const step of ordered) {
    if (step.type === 'event') {
      const result = registerConductEvent({
        graph,
        curators,
        snapshotByteLengths,
        input: step.input,
        occurredAt: step.occurredAt,
        sink,
      });
      graph = result.graph;
    } else {
      const result = registerConductLink({
        graph,
        curators,
        snapshotByteLengths,
        input: step.input,
        sink,
      });
      graph = result.graph;
    }
  }
  return graph;
}