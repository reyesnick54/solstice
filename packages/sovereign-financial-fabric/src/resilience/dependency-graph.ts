export type DependencyNodeKind = 'SERVICE' | 'DATASTORE' | 'EXTERNAL' | 'WORKER' | 'SECURITY';

export type DependencyNode = {
  readonly id: string;
  readonly kind: DependencyNodeKind;
  readonly singlePointOfFailure: boolean;
  readonly sharedAcrossDomains: boolean;
  readonly notes: string;
};

export type DependencyEdge = {
  readonly from: string;
  readonly to: string;
  readonly critical: boolean;
};

export type InfrastructureDependencyGraph = {
  readonly nodes: readonly DependencyNode[];
  readonly edges: readonly DependencyEdge[];
  readonly singlePointsOfFailure: readonly string[];
};

const NODES: readonly DependencyNode[] = Object.freeze([
  Object.freeze({ id: 'postgres-primary', kind: 'DATASTORE', singlePointOfFailure: true, sharedAcrossDomains: true, notes: 'Single primary in sandbox; HA claimed only in staging+ profiles' }),
  Object.freeze({ id: 'postgres-replica', kind: 'DATASTORE', singlePointOfFailure: false, sharedAcrossDomains: true, notes: 'Optional read replica; lag not guaranteed zero in sandbox' }),
  Object.freeze({ id: 'identity-sessions', kind: 'SECURITY', singlePointOfFailure: false, sharedAcrossDomains: true, notes: 'packages/identity' }),
  Object.freeze({ id: 'execution-authority-hmac', kind: 'SECURITY', singlePointOfFailure: false, sharedAcrossDomains: true, notes: 'packages/permissions KeyProvider' }),
  Object.freeze({ id: 'kms-hsm', kind: 'SECURITY', singlePointOfFailure: true, sharedAcrossDomains: true, notes: 'HSM path inactive; fixture keys in simulation' }),
  Object.freeze({ id: 'bank-provider-a', kind: 'EXTERNAL', singlePointOfFailure: false, sharedAcrossDomains: false, notes: 'Sandbox fixture only' }),
  Object.freeze({ id: 'payment-provider-b', kind: 'EXTERNAL', singlePointOfFailure: false, sharedAcrossDomains: false, notes: 'Sandbox fixture only' }),
  Object.freeze({ id: 'nexus-relay-pool', kind: 'SERVICE', singlePointOfFailure: false, sharedAcrossDomains: false, notes: 'Multi-relay; loss of one tolerable' }),
  Object.freeze({ id: 'settlement-worker', kind: 'WORKER', singlePointOfFailure: false, sharedAcrossDomains: true, notes: 'Leased workers; concurrent recovery fenced' }),
  Object.freeze({ id: 'outbox-dispatcher', kind: 'WORKER', singlePointOfFailure: false, sharedAcrossDomains: true, notes: 'Transactional outbox' }),
  Object.freeze({ id: 'ledger-service', kind: 'SERVICE', singlePointOfFailure: false, sharedAcrossDomains: true, notes: 'Kernel-gated' }),
  Object.freeze({ id: 'evidence-vault', kind: 'DATASTORE', singlePointOfFailure: false, sharedAcrossDomains: true, notes: 'Append-only hash chain' }),
  Object.freeze({ id: 'blockchain-validators', kind: 'SERVICE', singlePointOfFailure: false, sharedAcrossDomains: false, notes: '3+2+2 domain placement in dev profile' }),
  Object.freeze({ id: 'object-storage-nexus', kind: 'DATASTORE', singlePointOfFailure: false, sharedAcrossDomains: false, notes: 'Encrypted payloads only; no plaintext archive' }),
  Object.freeze({ id: 'ai-model-provider', kind: 'EXTERNAL', singlePointOfFailure: true, sharedAcrossDomains: true, notes: 'Non-authoritative for financial state' }),
]);

const EDGES: readonly DependencyEdge[] = Object.freeze([
  Object.freeze({ from: 'accounts-api', to: 'postgres-primary', critical: true }),
  Object.freeze({ from: 'accounts-api', to: 'ledger-service', critical: true }),
  Object.freeze({ from: 'accounts-api', to: 'identity-sessions', critical: true }),
  Object.freeze({ from: 'ledger-service', to: 'postgres-primary', critical: true }),
  Object.freeze({ from: 'ledger-service', to: 'execution-authority-hmac', critical: true }),
  Object.freeze({ from: 'atlas-settlement', to: 'postgres-primary', critical: true }),
  Object.freeze({ from: 'atlas-settlement', to: 'settlement-worker', critical: true }),
  Object.freeze({ from: 'atlas-settlement', to: 'bank-provider-a', critical: false }),
  Object.freeze({ from: 'prism-rails', to: 'payment-provider-b', critical: false }),
  Object.freeze({ from: 'nexus-relay-pool', to: 'object-storage-nexus', critical: true }),
  Object.freeze({ from: 'nexus-relay-pool', to: 'identity-sessions', critical: true }),
  Object.freeze({ from: 'outbox-dispatcher', to: 'postgres-primary', critical: true }),
  Object.freeze({ from: 'helios-agent-runtime', to: 'ai-model-provider', critical: false }),
  Object.freeze({ from: 'exchange-matching', to: 'ledger-service', critical: true }),
  Object.freeze({ from: 'blockchain-validators', to: 'postgres-replica', critical: false }),
]);

export function buildInfrastructureDependencyGraph(): InfrastructureDependencyGraph {
  const spofs = NODES.filter((n) => n.singlePointOfFailure).map((n) => n.id);
  return Object.freeze({
    nodes: NODES,
    edges: EDGES,
    singlePointsOfFailure: Object.freeze(spofs),
  });
}