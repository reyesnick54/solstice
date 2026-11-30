import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type DependencyGraphNode = {
  readonly id: string;
  readonly kind: string;
  readonly status: string;
};

export type DependencyGraphEdge = {
  readonly from: string;
  readonly to: string;
  readonly relation: string;
};

export type Sff3DependencyGraphSlice = {
  readonly schemaVersion: number;
  readonly sff3Reference: 'SFF3-053';
  readonly anchorNodes: readonly DependencyGraphNode[];
  readonly integrationEdges: readonly DependencyGraphEdge[];
};

const ANCHOR_NODE_IDS = [
  'packages/sovereign-financial-fabric',
  'packages/sunrey-chain',
  'packages/ledger',
  'packages/sunrey-exchange',
  'packages/information-market',
  'packages/personal-data-vault',
  'packages/personal-economic-graph',
  'packages/platform/src/helios',
  'packages/payments',
  'packages/kernel',
] as const;

const INTEGRATION_EDGES: readonly DependencyGraphEdge[] = Object.freeze([
  { from: 'packages/sovereign-financial-fabric/src/nexus', to: 'packages/payments/src/prism', relation: 'settlement-orchestration' },
  { from: 'packages/sovereign-financial-fabric/src/nexus', to: 'packages/information-market', relation: 'hin-service-request' },
  { from: 'packages/sovereign-financial-fabric/src/nexus', to: 'packages/personal-data-vault', relation: 'vault-reference-only' },
  { from: 'packages/sovereign-financial-fabric/src/ecosystem-integration', to: 'packages/kernel', relation: 'action-intent-eligibility' },
  { from: 'packages/payments/src/prism', to: 'packages/sunrey-exchange', relation: 'native-asset-trade' },
  { from: 'packages/payments/src/atlas', to: 'packages/ledger', relation: 'reconciliation-read' },
  { from: 'packages/platform/src/helios', to: 'packages/sovereign-financial-fabric/src/nexus', relation: 'discovery-recommendation' },
  { from: 'packages/personal-economic-graph', to: 'packages/sovereign-financial-fabric/src/nexus', relation: 'productive-capacity' },
  { from: 'packages/sunrey-chain/src/access', to: 'packages/payments/src/prism', relation: 'merchant-settlement' },
]);

export function buildSff3EcosystemDependencyGraphSlice(repoRoot: string): Sff3DependencyGraphSlice {
  const fullPath = join(repoRoot, 'docs/architecture/sff-3.0/dependency-graph.json');
  const full = JSON.parse(readFileSync(fullPath, 'utf8')) as {
    schemaVersion: number;
    nodes: DependencyGraphNode[];
  };
  const anchorSet = new Set(ANCHOR_NODE_IDS);
  const fromFile = full.nodes.filter((n) => anchorSet.has(n.id as (typeof ANCHOR_NODE_IDS)[number]));
  const present = new Set(fromFile.map((n) => n.id));
  const synthetic: DependencyGraphNode[] = [];
  for (const id of ANCHOR_NODE_IDS) {
    if (!present.has(id)) {
      synthetic.push(Object.freeze({ id, kind: 'package', status: 'IMPLEMENTED' }));
    }
  }
  const anchorNodes = [...fromFile, ...synthetic];
  return Object.freeze({
    schemaVersion: full.schemaVersion,
    sff3Reference: 'SFF3-053',
    anchorNodes: Object.freeze(anchorNodes),
    integrationEdges: INTEGRATION_EDGES,
  });
}