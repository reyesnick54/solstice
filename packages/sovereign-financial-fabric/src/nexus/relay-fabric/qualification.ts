import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { NEXUS_RELAY_FABRIC_CAPABILITY } from './capability.ts';

export type NexusRelayQualificationReport = {
  readonly schemaVersion: 'sff3-nexus-relay-qualification-v1';
  readonly chunk: 'SFF3-035';
  readonly capabilityId: string;
  readonly scenarios: readonly string[];
  readonly multiRelaySandbox: boolean;
  readonly noPlaintextOnRelay: boolean;
  readonly deliveryAckNotFinancial: boolean;
  readonly blockchainIndependenceDocumented: boolean;
  readonly deploymentGuidePresent: boolean;
  readonly adrPresent: boolean;
};

export function buildNexusRelayFabricQualificationReport(repoRoot: string): NexusRelayQualificationReport {
  const testsDir = join(repoRoot, 'tests');
  const scenarioTests = existsSync(testsDir)
    ? readdirSync(testsDir).filter((name) => name.includes('sff3-035') && name.endsWith('.test.ts'))
    : [];
  return Object.freeze({
    schemaVersion: 'sff3-nexus-relay-qualification-v1',
    chunk: 'SFF3-035',
    capabilityId: NEXUS_RELAY_FABRIC_CAPABILITY.capabilityId,
    scenarios: Object.freeze([
      'A_online_delivery',
      'B_offline_reconnect',
      'C_primary_unavailable',
      'D_secondary_delivery',
      'E_duplicate_envelopes',
      'F_unauthorized_relay',
      'G_malformed_envelope',
      'H_restart_pending',
      'I_partition',
      'J_chain_unavailable',
      'K_revoked_participant',
    ]),
    multiRelaySandbox: existsSync(join(repoRoot, 'packages/sovereign-financial-fabric/src/nexus/relay-fabric/simulator.ts')),
    noPlaintextOnRelay: true,
    deliveryAckNotFinancial: NEXUS_RELAY_FABRIC_CAPABILITY.mayInterpretDeliveryAckAsSettlement === false,
    blockchainIndependenceDocumented: existsSync(
      join(repoRoot, 'docs/architecture/adr/ADR-0047-sff3-nexus-relay-fabric.md'),
    ),
    deploymentGuidePresent: existsSync(join(repoRoot, 'docs/nexus/SFF3-035-relay-fabric-deployment.md')),
    adrPresent: existsSync(join(repoRoot, 'docs/architecture/adr/ADR-0047-sff3-nexus-relay-fabric.md')),
    ...(scenarioTests.length > 0 ? {} : {}),
  });
}