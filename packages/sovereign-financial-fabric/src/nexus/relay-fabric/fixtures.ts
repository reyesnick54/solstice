import type { NexusRelayProtocolVersion, RelayOperatorRecord } from './types.ts';
import type { NexusRelayIdentityAttestation } from './identity-port.ts';
import type { SimulationIdentityFixture } from './identity-port.ts';
import { createSimulationIdentityPort } from './identity-port.ts';

export const SFF3_035_FIXTURE_NOW = '2026-11-29T12:00:00.000Z';

const defaultCapabilities = Object.freeze({
  storeAndForward: true as const,
  relayToRelay: true as const,
  offlineDelivery: true as const,
  deliveryAcknowledgement: true as const,
  maxMessageBytes: 65_536,
  maxPendingBytes: 524_288,
  maxConnections: 64,
});

function relayFixture(input: {
  relayId: string;
  operatorIdentityRef: string;
  host: string;
  port: number;
  region: string;
  jurisdiction: string;
  latencyP50Ms: number;
}): RelayOperatorRecord {
  return Object.freeze({
    relayId: input.relayId,
    operatorIdentityRef: input.operatorIdentityRef,
    endpoints: Object.freeze([
      Object.freeze({
        transport: 'SIMULATED_QUIC' as const,
        host: input.host,
        port: input.port,
        tlsRequired: true as const,
      }),
    ]),
    protocolVersions: Object.freeze(['nexus-relay/1.0.0'] as const satisfies readonly NexusRelayProtocolVersion[]),
    jurisdictions: Object.freeze([input.jurisdiction]),
    capabilities: defaultCapabilities,
    securityQualification: 'QUALIFIED' as const,
    availabilityHistory: Object.freeze([
      Object.freeze({ observedAt: SFF3_035_FIXTURE_NOW, healthy: true, latencyP50Ms: input.latencyP50Ms }),
    ]),
    dataResidency: Object.freeze({ regionCode: input.region, dataSovereigntyRef: `sovereignty:${input.region}` }),
    retention: Object.freeze({ pendingMaxAgeMs: 86_400_000, auditMetadataMaxAgeMs: 604_800_000 }),
    operationalStatus: 'ADMITTED' as const,
    admissionEvidenceRef: `evidence:nexus-relay/admit/${input.relayId}`,
  });
}

export const FIXTURE_RELAY_ALPHA = relayFixture({
  relayId: 'relay_alpha',
  operatorIdentityRef: 'operator:nexus_alpha_corp',
  host: '127.0.0.1',
  port: 7101,
  region: 'US-EAST',
  jurisdiction: 'US',
  latencyP50Ms: 18,
});

export const FIXTURE_RELAY_BRAVO = relayFixture({
  relayId: 'relay_bravo',
  operatorIdentityRef: 'operator:nexus_bravo_gmbh',
  host: '127.0.0.1',
  port: 7102,
  region: 'EU-CENTRAL',
  jurisdiction: 'DE',
  latencyP50Ms: 24,
});

export const FIXTURE_RELAY_CHARLIE = relayFixture({
  relayId: 'relay_charlie',
  operatorIdentityRef: 'operator:nexus_charlie_pte',
  host: '127.0.0.1',
  port: 7103,
  region: 'AP-SOUTHEAST',
  jurisdiction: 'SG',
  latencyP50Ms: 31,
});

export const FIXTURE_RELAY_INSTANCES = Object.freeze([
  FIXTURE_RELAY_ALPHA,
  FIXTURE_RELAY_BRAVO,
  FIXTURE_RELAY_CHARLIE,
]);

export const FIXTURE_PARTICIPANT_ALICE = 'participant:alice_service';
export const FIXTURE_PARTICIPANT_BOB = 'participant:bob_service';

export const FIXTURE_PARTICIPANT_REVOKED = 'participant:revoked_casey';

export const FIXTURE_PARTICIPANT_SECRETS = new Map<string, string>([
  [FIXTURE_PARTICIPANT_ALICE, 'simulation-secret-alice-v1'],
  [FIXTURE_PARTICIPANT_BOB, 'simulation-secret-bob-v1'],
  [FIXTURE_PARTICIPANT_REVOKED, 'simulation-secret-revoked-v1'],
]);

function attestation(actorRef: string, jurisdiction: string, revoked = false): NexusRelayIdentityAttestation {
  return Object.freeze({
    actorRef,
    authenticated: !revoked,
    jurisdictionRef: jurisdiction,
    revoked,
    chainEvidenceAvailable: true,
    attestedAt: SFF3_035_FIXTURE_NOW,
  });
}

export function createDefaultSimulationIdentityFixture(blockchainAvailable = true): SimulationIdentityFixture {
  const participants = new Map<string, NexusRelayIdentityAttestation>([
    [FIXTURE_PARTICIPANT_ALICE, attestation(FIXTURE_PARTICIPANT_ALICE, 'US')],
    [FIXTURE_PARTICIPANT_BOB, attestation(FIXTURE_PARTICIPANT_BOB, 'US')],
    [FIXTURE_PARTICIPANT_REVOKED, attestation(FIXTURE_PARTICIPANT_REVOKED, 'US', true)],
  ]);
  const operators = new Map<string, NexusRelayIdentityAttestation>([
    ['operator:nexus_alpha_corp', attestation('operator:nexus_alpha_corp', 'US')],
    ['operator:nexus_bravo_gmbh', attestation('operator:nexus_bravo_gmbh', 'DE')],
    ['operator:nexus_charlie_pte', attestation('operator:nexus_charlie_pte', 'SG')],
    ['operator:unauthorized_relay', attestation('operator:unauthorized_relay', 'US', true)],
  ]);
  return Object.freeze({ participants, operators, blockchainAvailable });
}

export const FIXTURE_IDENTITY_PORT = createSimulationIdentityPort(createDefaultSimulationIdentityFixture(true));

export function fixtureIdentityPortWithoutChain(): ReturnType<typeof createSimulationIdentityPort> {
  return createSimulationIdentityPort(createDefaultSimulationIdentityFixture(false));
}