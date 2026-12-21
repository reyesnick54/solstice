import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import type { CegEdge } from './edges.ts';
import type { CegNode } from './nodes.ts';
import { compareUtcInstant } from './time.ts';

export type CegGraphQueryMode = 'asKnown' | 'asPublished' | 'validAt';

export type CegGraphSnapshot = {
  readonly mode: CegGraphQueryMode;
  readonly at: UtcInstant;
  readonly nodes: readonly CegNode[];
  readonly edges: readonly CegEdge[];
  readonly digest: string;
};

type CegRevisionEntity = {
  readonly nodeId?: string;
  readonly edgeId?: string;
  readonly version: bigint;
  readonly validTime: UtcInstant;
  readonly knowableAt: UtcInstant;
  readonly recordedAt: UtcInstant;
  readonly supersedes?: string;
};

function entityId(entity: CegRevisionEntity): string {
  return entity.nodeId ?? entity.edgeId ?? '';
}

function chainRootId<T extends CegRevisionEntity>(entity: T, byId: ReadonlyMap<string, T>): string {
  let currentId = entityId(entity);
  const visited = new Set<string>();
  while (true) {
    const current = byId.get(currentId);
    if (!current?.supersedes || visited.has(currentId)) {
      return currentId;
    }
    visited.add(currentId);
    currentId = current.supersedes;
  }
}

function isLaterRevision<T extends CegRevisionEntity>(left: T, right: T): T {
  if (left.version !== right.version) {
    return left.version > right.version ? left : right;
  }
  const recorded = compareUtcInstant(left.recordedAt, right.recordedAt);
  if (recorded !== 0) {
    return recorded > 0 ? left : right;
  }
  return entityId(left).localeCompare(entityId(right)) >= 0 ? left : right;
}

function selectRevisionHeads<T extends CegRevisionEntity>(
  items: readonly T[],
  include: (item: T) => boolean,
  idKey: (item: T) => string,
): readonly T[] {
  const filtered = items.filter(include);
  const byId = new Map(filtered.map((item) => [idKey(item), item]));
  const buckets = new Map<string, T[]>();
  for (const item of filtered) {
    const root = chainRootId(item, byId);
    const bucket = buckets.get(root) ?? [];
    bucket.push(item);
    buckets.set(root, bucket);
  }
  const heads: T[] = [];
  for (const bucket of buckets.values()) {
    const head = bucket.reduce((best, next) => isLaterRevision(best, next));
    heads.push(head);
  }
  return Object.freeze(
    heads.sort((a, b) => idKey(a).localeCompare(idKey(b))),
  );
}

export function queryCegNodes(
  nodes: readonly CegNode[],
  mode: CegGraphQueryMode,
  at: UtcInstant,
): readonly CegNode[] {
  const include = (node: CegNode): boolean => {
    if (mode === 'asKnown') {
      return compareUtcInstant(node.recordedAt, at) <= 0;
    }
    if (mode === 'asPublished') {
      return compareUtcInstant(node.knowableAt, at) <= 0;
    }
    return compareUtcInstant(node.validTime, at) <= 0;
  };
  return selectRevisionHeads(nodes, include, (node) => node.nodeId) as readonly CegNode[];
}

export function queryCegEdges(
  edges: readonly CegEdge[],
  mode: CegGraphQueryMode,
  at: UtcInstant,
): readonly CegEdge[] {
  const include = (edge: CegEdge): boolean => {
    if (mode === 'asKnown') {
      return compareUtcInstant(edge.recordedAt, at) <= 0;
    }
    if (mode === 'asPublished') {
      return compareUtcInstant(edge.knowableAt, at) <= 0;
    }
    return compareUtcInstant(edge.validTime, at) <= 0;
  };
  return selectRevisionHeads(edges, include, (edge) => edge.edgeId) as readonly CegEdge[];
}

export function cegGraphSnapshotDigest(input: {
  readonly mode: CegGraphQueryMode;
  readonly at: UtcInstant;
  readonly nodes: readonly CegNode[];
  readonly edges: readonly CegEdge[];
}): string {
  return civicRecordDigest('sunrey/civic/ceg_snapshot/v1', {
    schemaVersion: 'cip.ceg_snapshot.v1',
    mode: input.mode,
    at: input.at,
    nodes: [...input.nodes].map((node) => ({
      nodeId: node.nodeId,
      kind: node.kind,
      version: node.version.toString(),
      validTime: node.validTime,
      knowableAt: node.knowableAt,
      recordedAt: node.recordedAt,
      supersedes: node.supersedes ?? null,
      bodyDigest: civicRecordDigest('sunrey/civic/ceg_node_revision/v1', node as unknown as Record<string, unknown>),
    })),
    edges: [...input.edges].map((edge) => ({
      edgeId: edge.edgeId,
      kind: edge.kind,
      version: edge.version.toString(),
      validTime: edge.validTime,
      knowableAt: edge.knowableAt,
      recordedAt: edge.recordedAt,
      supersedes: edge.supersedes ?? null,
      fromNodeId: edge.fromNodeId,
      toNodeId: edge.toNodeId,
      bodyDigest: civicRecordDigest('sunrey/civic/ceg_edge_revision/v1', edge as unknown as Record<string, unknown>),
    })),
  });
}

export function buildCegGraphSnapshot(input: {
  readonly mode: CegGraphQueryMode;
  readonly at: UtcInstant;
  readonly nodes: readonly CegNode[];
  readonly edges: readonly CegEdge[];
}): CegGraphSnapshot {
  const nodes = queryCegNodes(input.nodes, input.mode, input.at);
  const nodeIds = new Set(nodes.map((node) => node.nodeId));
  const edges = queryCegEdges(input.edges, input.mode, input.at).filter(
    (edge) => nodeIds.has(edge.fromNodeId) && nodeIds.has(edge.toNodeId),
  );
  const partial = Object.freeze({ mode: input.mode, at: input.at, nodes, edges });
  return Object.freeze({
    ...partial,
    digest: cegGraphSnapshotDigest(partial),
  });
}

export const asKnown = (nodes: readonly CegNode[], edges: readonly CegEdge[], at: UtcInstant): CegGraphSnapshot =>
  buildCegGraphSnapshot({ mode: 'asKnown', at, nodes, edges });

export const asPublished = (
  nodes: readonly CegNode[],
  edges: readonly CegEdge[],
  at: UtcInstant,
): CegGraphSnapshot => buildCegGraphSnapshot({ mode: 'asPublished', at, nodes, edges });

export const validAt = (nodes: readonly CegNode[], edges: readonly CegEdge[], at: UtcInstant): CegGraphSnapshot =>
  buildCegGraphSnapshot({ mode: 'validAt', at, nodes, edges });