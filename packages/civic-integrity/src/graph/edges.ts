import type { CegRevisionMetadata } from './time.ts';

export type CegEdgeKind =
  | 'CREATES'
  | 'BINDS'
  | 'EVIDENCES'
  | 'CONCERNS'
  | 'REPLIES_TO'
  | 'SUPERSEDES';

/** Instrument -> Commitment */
export type CegCreatesEdge = CegRevisionMetadata & {
  readonly edgeId: string;
  readonly kind: 'CREATES';
  readonly fromNodeId: string;
  readonly toNodeId: string;
};

/** Commitment -> Subject */
export type CegBindsEdge = CegRevisionMetadata & {
  readonly edgeId: string;
  readonly kind: 'BINDS';
  readonly fromNodeId: string;
  readonly toNodeId: string;
};

/** Evidence -> Event or Claim */
export type CegEvidencesEdge = CegRevisionMetadata & {
  readonly edgeId: string;
  readonly kind: 'EVIDENCES';
  readonly fromNodeId: string;
  readonly toNodeId: string;
};

/** Claim -> Commitment or Event */
export type CegConcernsEdge = CegRevisionMetadata & {
  readonly edgeId: string;
  readonly kind: 'CONCERNS';
  readonly fromNodeId: string;
  readonly toNodeId: string;
};

/** Rebuttal -> Claim */
export type CegRepliesToEdge = CegRevisionMetadata & {
  readonly edgeId: string;
  readonly kind: 'REPLIES_TO';
  readonly fromNodeId: string;
  readonly toNodeId: string;
};

/** Revision -> earlier version (node or edge identity chain). */
export type CegSupersedesEdge = CegRevisionMetadata & {
  readonly edgeId: string;
  readonly kind: 'SUPERSEDES';
  readonly fromNodeId: string;
  readonly toNodeId: string;
};

export type CegEdge =
  | CegCreatesEdge
  | CegBindsEdge
  | CegEvidencesEdge
  | CegConcernsEdge
  | CegRepliesToEdge
  | CegSupersedesEdge;

export type CegEdgeStore = {
  readonly edges: ReadonlyMap<string, CegEdge>;
};

export function createCegEdgeStore(edges: readonly CegEdge[] = []): CegEdgeStore {
  const map = new Map<string, CegEdge>();
  for (const edge of edges) {
    map.set(edge.edgeId, edge);
  }
  return Object.freeze({ edges: map });
}