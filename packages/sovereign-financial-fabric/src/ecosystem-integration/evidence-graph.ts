export const EVIDENCE_GRAPH_NODE_KINDS = [
  'IDENTITY',
  'CONSENT',
  'ECONOMIC_RIGHT',
  'COMMERCIAL_AGREEMENT',
  'ECONOMIC_INTENT',
  'ACTION_INTENT',
  'RESOURCE_RESERVATION',
  'FINANCIAL_RESERVATION',
  'VERIFIED_DELIVERY',
  'SETTLEMENT',
  'RECONCILIATION',
  'ECONOMIC_CONTRIBUTION',
] as const;

export type EvidenceGraphNodeKind = (typeof EVIDENCE_GRAPH_NODE_KINDS)[number];

export type EvidenceGraphNode = {
  readonly nodeId: string;
  readonly kind: EvidenceGraphNodeKind;
  readonly ref: string;
  readonly correlationId: string;
};

export type EvidenceGraphEdge = {
  readonly edgeId: string;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly relation: string;
};

export type UnifiedEconomicEvidenceGraph = {
  readonly schemaVersion: 'sunrey.sff3.economic-evidence-graph.v1';
  readonly correlationId: string;
  readonly nodes: readonly EvidenceGraphNode[];
  readonly edges: readonly EvidenceGraphEdge[];
};

export function buildUnifiedEconomicEvidenceGraph(input: {
  readonly correlationId: string;
  readonly nodes: readonly EvidenceGraphNode[];
  readonly edges: readonly EvidenceGraphEdge[];
}): UnifiedEconomicEvidenceGraph {
  return Object.freeze({
    schemaVersion: 'sunrey.sff3.economic-evidence-graph.v1',
    correlationId: input.correlationId,
    nodes: Object.freeze([...input.nodes]),
    edges: Object.freeze([...input.edges]),
  });
}