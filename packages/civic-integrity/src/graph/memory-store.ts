import type { UtcInstant } from '@solstice/domain';

import type { CegEdge } from './edges.ts';
import type { CegNode } from './nodes.ts';
import { requireCanonicalCegUtcInstant } from './canonical-instant.ts';
import type { CegStoreAppendResult, CegStorePort } from './port.ts';
import { asKnown, asPublished, validAt } from './query.ts';
import { normalizeCegEdgeTimes, normalizeCegNodeTimes } from './serialize.ts';
import { validateCegEdge, validateCegNode } from './validate.ts';

export type InMemoryCegStore = CegStorePort & {
  readonly snapshot: () => { readonly nodes: readonly CegNode[]; readonly edges: readonly CegEdge[] };
};

export function createInMemoryCegStore(
  seed: { readonly nodes?: readonly CegNode[]; readonly edges?: readonly CegEdge[] } = {},
): InMemoryCegStore {
  const nodes = new Map<string, CegNode>();
  const edges = new Map<string, CegEdge>();

  for (const node of seed.nodes ?? []) {
    nodes.set(node.nodeId, node);
  }
  for (const edge of seed.edges ?? []) {
    edges.set(edge.edgeId, edge);
  }

  const rejectNonCanonical = (value: UtcInstant): CegStoreAppendResult | null => {
    try {
      requireCanonicalCegUtcInstant(value);
      return null;
    } catch {
      return { ok: false, code: 'NON_CANONICAL_INSTANT' };
    }
  };

  const appendNode = (node: CegNode): CegStoreAppendResult => {
    for (const instant of [node.validTime, node.knowableAt, node.recordedAt]) {
      const reject = rejectNonCanonical(instant);
      if (reject) {
        return reject;
      }
    }
    if (nodes.has(node.nodeId)) {
      return { ok: false, code: 'DUPLICATE_ID' };
    }
    const normalized = normalizeCegNodeTimes(node);
    const validation = validateCegNode(normalized);
    if (!validation.ok) {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
    nodes.set(normalized.nodeId, normalized);
    return { ok: true };
  };

  const appendEdge = (edge: CegEdge): CegStoreAppendResult => {
    for (const instant of [edge.validTime, edge.knowableAt, edge.recordedAt]) {
      const reject = rejectNonCanonical(instant);
      if (reject) {
        return reject;
      }
    }
    if (edges.has(edge.edgeId)) {
      return { ok: false, code: 'DUPLICATE_ID' };
    }
    const normalized = normalizeCegEdgeTimes(edge);
    const validation = validateCegEdge(normalized);
    if (!validation.ok) {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
    edges.set(normalized.edgeId, normalized);
    return { ok: true };
  };

  const allNodes = (): readonly CegNode[] => Object.freeze([...nodes.values()]);
  const allEdges = (): readonly CegEdge[] => Object.freeze([...edges.values()]);

  return Object.freeze({
    appendNode,
    appendEdge,
    listNodes: allNodes,
    listEdges: allEdges,
    asKnown: (at: UtcInstant) => asKnown(allNodes(), allEdges(), at),
    asPublished: (at: UtcInstant) => asPublished(allNodes(), allEdges(), at),
    validAt: (at: UtcInstant) => validAt(allNodes(), allEdges(), at),
    snapshot: () => Object.freeze({ nodes: allNodes(), edges: allEdges() }),
  });
}