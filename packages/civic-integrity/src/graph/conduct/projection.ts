import type { UtcInstant } from '@solstice/domain';

import type { CegEdge, CegEdgeStore } from '../edges.ts';
import type { CegNode, CegNodeStore } from '../nodes.ts';
import { compareUtcInstant } from '../time.ts';

export type CegKnownGraph = {
  readonly nodes: CegNodeStore;
  readonly edges: CegEdgeStore;
};

function knownAt(recordedAt: UtcInstant, asOf: UtcInstant): boolean {
  return compareUtcInstant(recordedAt, asOf) <= 0;
}

/**
 * Bitemporal projection: only nodes and edges with recorded_at <= asOf (I6).
 */
export function asKnown(graph: CegKnownGraph, asOf: UtcInstant): CegKnownGraph {
  const nodes = new Map<string, CegNode>();
  for (const [id, node] of graph.nodes.nodes) {
    if (knownAt(node.recordedAt, asOf)) {
      nodes.set(id, node);
    }
  }
  const edges = new Map<string, CegEdge>();
  for (const [id, edge] of graph.edges.edges) {
    if (knownAt(edge.recordedAt, asOf)) {
      edges.set(id, edge);
    }
  }
  return Object.freeze({
    nodes: Object.freeze({ nodes }),
    edges: Object.freeze({ edges }),
  });
}

export function conductLinksForCommitment(
  graph: CegKnownGraph,
  commitmentNodeId: string,
  asOf: UtcInstant,
): readonly CegEdge[] {
  const projected = asKnown(graph, asOf);
  const links: CegEdge[] = [];
  for (const edge of projected.edges.edges.values()) {
    if (edge.kind === 'CONCERNS' && edge.toNodeId === commitmentNodeId) {
      links.push(edge);
    }
    if (edge.kind === 'EVIDENCES') {
      const target = projected.nodes.nodes.get(edge.toNodeId);
      if (target?.kind !== 'EVENT') {
        continue;
      }
      for (const concern of projected.edges.edges.values()) {
        if (
          concern.kind === 'CONCERNS' &&
          concern.fromNodeId === edge.toNodeId &&
          concern.toNodeId === commitmentNodeId
        ) {
          links.push(edge);
          links.push(concern);
        }
      }
    }
  }
  return Object.freeze(links);
}