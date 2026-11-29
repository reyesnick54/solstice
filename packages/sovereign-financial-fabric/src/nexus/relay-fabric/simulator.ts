import type { Sff3CorrelationId } from '../../correlation/index.ts';
import { signRelayEnvelope, type RelayEnvelope } from './envelope.ts';
import { RelayOperatorRegistry } from './registry.ts';
import { NexusRelayMesh } from './mesh.ts';
import { FIXTURE_PARTICIPANT_SECRETS, FIXTURE_RELAY_INSTANCES, FIXTURE_IDENTITY_PORT } from './fixtures.ts';
import type { NexusRelayIdentityPort } from './identity-port.ts';
import { NexusRelayDuplicateTracker } from './duplicate-tracker.ts';
import { NexusRelayNode } from './relay-node.ts';

export type NexusRelaySandboxNetwork = {
  readonly registry: RelayOperatorRegistry;
  readonly mesh: NexusRelayMesh;
  readonly identity: NexusRelayIdentityPort;
  readonly duplicateTracker: NexusRelayDuplicateTracker;
};

export function createThreeRelaySandboxNetwork(identity: NexusRelayIdentityPort = FIXTURE_IDENTITY_PORT): NexusRelaySandboxNetwork {
  const registry = new RelayOperatorRegistry();
  const mesh = new NexusRelayMesh();
  const duplicateTracker = new NexusRelayDuplicateTracker();
  for (const relay of FIXTURE_RELAY_INSTANCES) {
    registry.register(relay);
    const node = new NexusRelayNode(relay, identity, FIXTURE_PARTICIPANT_SECRETS, duplicateTracker);
    const refusal = node.admitOperator('2026-11-29T12:00:00.000Z');
    if (refusal) {
      throw new Error(refusal.message);
    }
    mesh.register(node);
  }
  return Object.freeze({ registry, mesh, identity, duplicateTracker });
}

export function fixtureSignedEnvelope(input: {
  readonly envelopeId: string;
  readonly correlationId: Sff3CorrelationId;
  readonly senderServiceRef: string;
  readonly recipientServiceRef: string;
  readonly ciphertextRef: string;
  readonly nonce: string;
  readonly createdAt: string;
  readonly expiresAt: string;
}): RelayEnvelope {
  const secret = FIXTURE_PARTICIPANT_SECRETS.get(input.senderServiceRef);
  if (!secret) {
    throw new Error(`missing fixture secret for ${input.senderServiceRef}`);
  }
  return signRelayEnvelope(
    Object.freeze({
      envelopeId: input.envelopeId,
      correlationId: input.correlationId,
      protocolVersion: 'nexus-relay/1.0.0',
      senderServiceRef: input.senderServiceRef,
      recipientServiceRef: input.recipientServiceRef,
      ciphertextRef: input.ciphertextRef,
      contentType: 'ECONOMIC_MESSAGE',
      createdAt: input.createdAt,
      expiresAt: input.expiresAt,
      nonce: input.nonce,
    }),
    secret,
  );
}