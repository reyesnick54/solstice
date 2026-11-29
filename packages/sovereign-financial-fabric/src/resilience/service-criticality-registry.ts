export type CriticalityDimension =
  | 'FINANCIAL'
  | 'MONETARY'
  | 'SECURITY'
  | 'PRIVACY'
  | 'COMMUNICATION'
  | 'OPERATIONAL';

export type ServiceCriticalityEntry = {
  readonly serviceId: string;
  readonly owner: string;
  readonly criticality: Readonly<Record<CriticalityDimension, 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>>;
  readonly rtoTargetSeconds: number;
  readonly rpoTargetSeconds: number;
  readonly degradedBehavior: string;
  readonly operationalDependency: readonly string[];
};

export const SFF3_SERVICE_CRITICALITY_REGISTRY: readonly ServiceCriticalityEntry[] = Object.freeze([
  Object.freeze({
    serviceId: 'compliance-kernel',
    owner: 'packages/kernel',
    criticality: Object.freeze({
      FINANCIAL: 'CRITICAL',
      MONETARY: 'CRITICAL',
      SECURITY: 'CRITICAL',
      PRIVACY: 'HIGH',
      COMMUNICATION: 'LOW',
      OPERATIONAL: 'CRITICAL',
    }),
    rtoTargetSeconds: 120,
    rpoTargetSeconds: 0,
    degradedBehavior: 'Refuse consequential mutations; read-only posture permitted.',
    operationalDependency: Object.freeze(['postgres', 'evidence-vault']),
  }),
  Object.freeze({
    serviceId: 'ledger',
    owner: 'packages/ledger',
    criticality: Object.freeze({
      FINANCIAL: 'CRITICAL',
      MONETARY: 'CRITICAL',
      SECURITY: 'CRITICAL',
      PRIVACY: 'MEDIUM',
      COMMUNICATION: 'LOW',
      OPERATIONAL: 'CRITICAL',
    }),
    rtoTargetSeconds: 300,
    rpoTargetSeconds: 60,
    degradedBehavior: 'Financial read-only; no new journals without recovery verification.',
    operationalDependency: Object.freeze(['postgres', 'compliance-kernel']),
  }),
  Object.freeze({
    serviceId: 'accounts-api',
    owner: 'services/accounts',
    criticality: Object.freeze({
      FINANCIAL: 'CRITICAL',
      MONETARY: 'CRITICAL',
      SECURITY: 'HIGH',
      PRIVACY: 'HIGH',
      COMMUNICATION: 'MEDIUM',
      OPERATIONAL: 'CRITICAL',
    }),
    rtoTargetSeconds: 600,
    rpoTargetSeconds: 120,
    degradedBehavior: 'Scoped read-only for affected institutions when persistence uncertain.',
    operationalDependency: Object.freeze(['ledger', 'kernel', 'postgres']),
  }),
  Object.freeze({
    serviceId: 'prism-rails',
    owner: 'packages/payments/src/prism',
    criticality: Object.freeze({
      FINANCIAL: 'CRITICAL',
      MONETARY: 'HIGH',
      SECURITY: 'HIGH',
      PRIVACY: 'MEDIUM',
      COMMUNICATION: 'MEDIUM',
      OPERATIONAL: 'HIGH',
    }),
    rtoTargetSeconds: 900,
    rpoTargetSeconds: 300,
    degradedBehavior: 'Provider-route suspension; unknown external outcomes remain explicit.',
    operationalDependency: Object.freeze(['atlas', 'postgres', 'evidence-vault']),
  }),
  Object.freeze({
    serviceId: 'atlas-settlement',
    owner: 'packages/payments/src/atlas',
    criticality: Object.freeze({
      FINANCIAL: 'CRITICAL',
      MONETARY: 'CRITICAL',
      SECURITY: 'HIGH',
      PRIVACY: 'MEDIUM',
      COMMUNICATION: 'MEDIUM',
      OPERATIONAL: 'CRITICAL',
    }),
    rtoTargetSeconds: 600,
    rpoTargetSeconds: 120,
    degradedBehavior: 'Hold reservations; reconciliation-pending; no blind retry.',
    operationalDependency: Object.freeze(['ledger', 'postgres', 'prism-rails']),
  }),
  Object.freeze({
    serviceId: 'nexus-relay-fabric',
    owner: 'packages/sovereign-financial-fabric/src/nexus/relay-fabric',
    criticality: Object.freeze({
      FINANCIAL: 'MEDIUM',
      MONETARY: 'LOW',
      SECURITY: 'CRITICAL',
      PRIVACY: 'CRITICAL',
      COMMUNICATION: 'CRITICAL',
      OPERATIONAL: 'HIGH',
    }),
    rtoTargetSeconds: 1800,
    rpoTargetSeconds: 600,
    degradedBehavior: 'Reduced relay redundancy; offline queue; financial correctness independent.',
    operationalDependency: Object.freeze(['nexus-message-replication']),
  }),
  Object.freeze({
    serviceId: 'helios-agent-runtime',
    owner: 'packages/platform/src/helios',
    criticality: Object.freeze({
      FINANCIAL: 'LOW',
      MONETARY: 'LOW',
      SECURITY: 'HIGH',
      PRIVACY: 'HIGH',
      COMMUNICATION: 'MEDIUM',
      OPERATIONAL: 'MEDIUM',
    }),
    rtoTargetSeconds: 3600,
    rpoTargetSeconds: 3600,
    degradedBehavior: 'Agent recommendation-only; settlement does not require model availability.',
    operationalDependency: Object.freeze(['identity', 'sunrey-agent']),
  }),
  Object.freeze({
    serviceId: 'sunrey-chain-validators',
    owner: 'packages/sunrey-chain',
    criticality: Object.freeze({
      FINANCIAL: 'HIGH',
      MONETARY: 'HIGH',
      SECURITY: 'CRITICAL',
      PRIVACY: 'LOW',
      COMMUNICATION: 'MEDIUM',
      OPERATIONAL: 'HIGH',
    }),
    rtoTargetSeconds: 600,
    rpoTargetSeconds: 30,
    degradedBehavior: 'Temporary chain read degradation; native conservation verified on resume.',
    operationalDependency: Object.freeze(['validator-operator', 'postgres-indexer']),
  }),
  Object.freeze({
    serviceId: 'exchange-matching',
    owner: 'packages/sunrey-exchange',
    criticality: Object.freeze({
      FINANCIAL: 'CRITICAL',
      MONETARY: 'HIGH',
      SECURITY: 'HIGH',
      PRIVACY: 'LOW',
      COMMUNICATION: 'LOW',
      OPERATIONAL: 'HIGH',
    }),
    rtoTargetSeconds: 300,
    rpoTargetSeconds: 60,
    degradedBehavior: 'Native market restriction; uncrossed orders remain durable.',
    operationalDependency: Object.freeze(['ledger', 'custody', 'postgres']),
  }),
]);