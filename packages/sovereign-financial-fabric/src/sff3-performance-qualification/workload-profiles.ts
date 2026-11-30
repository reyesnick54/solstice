import type { Sff3WorkloadProfileId } from './types.ts';

export const SFF3_WORKLOAD_PROFILES: readonly {
  readonly id: Sff3WorkloadProfileId;
  readonly description: string;
  readonly primarySuites: readonly string[];
}[] = Object.freeze([
  {
    id: 'consumer_account_activity',
    description: 'Sandbox persona account reads, bootstrap, and balance projection paths.',
    primarySuites: Object.freeze(['api', 'financial']),
  },
  {
    id: 'consumer_payments',
    description: 'PRISM quotation, reservation, and ledger-affecting consumer flows (simulation).',
    primarySuites: Object.freeze(['financial', 'prism']),
  },
  {
    id: 'native_exchange_activity',
    description: 'Quote, order ingress, and settlement stages on canonical Exchange perf harness.',
    primarySuites: Object.freeze(['financial', 'blockchain']),
  },
  {
    id: 'institutional_treasury',
    description: 'ATLAS sync, Ledger Twin, spendability, settlement certificates, reconciliation.',
    primarySuites: Object.freeze(['atlas']),
  },
  {
    id: 'merchant_settlement',
    description: 'Cross-rail settlement and reconciliation mesh under PRISM/ATLAS simulation.',
    primarySuites: Object.freeze(['prism', 'atlas']),
  },
  {
    id: 'international_payments',
    description: 'PRISM route optimization, FX paths, and ESC capsule verification.',
    primarySuites: Object.freeze(['prism']),
  },
  {
    id: 'private_messaging',
    description: 'NEXUS encrypted delivery, replication, and offline-capable relay simulation.',
    primarySuites: Object.freeze(['nexus']),
  },
  {
    id: 'agent_commercial_negotiation',
    description: 'NEXUS negotiation turns with ATLAS coordinator budget gates and Helios advisory.',
    primarySuites: Object.freeze(['nexus', 'helios']),
  },
  {
    id: 'productive_machine_communications',
    description: 'Machine economic gateway deduplication and telemetry normalization load.',
    primarySuites: Object.freeze(['nexus']),
  },
  {
    id: 'mixed_economic_commerce',
    description: 'Progressive concurrent mix across API, financial, and messaging paths.',
    primarySuites: Object.freeze(['load', 'api', 'financial', 'nexus']),
  },
]);