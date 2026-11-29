import type { RelayOperatorRecord } from './types.ts';
import type { RelayOperatorRegistry } from './registry.ts';
import type { NexusRelayIdentityPort } from './identity-port.ts';
import { NexusRelayNode } from './relay-node.ts';
import type { NexusRelayMesh } from './mesh.ts';

export type RelayOnboardingPacket = {
  readonly relay: RelayOperatorRecord;
  readonly operatorSecret: string;
  readonly admissionEvidenceRef: string;
};

export function onboardRelayOperator(input: {
  readonly registry: RelayOperatorRegistry;
  readonly mesh: NexusRelayMesh;
  readonly identity: NexusRelayIdentityPort;
  readonly packet: RelayOnboardingPacket;
  readonly participantSecrets: ReadonlyMap<string, string>;
  readonly nowIso: string;
}): NexusRelayNode | { readonly error: string } {
  if (input.packet.relay.admissionEvidenceRef !== input.packet.admissionEvidenceRef) {
    return { error: 'admission evidence mismatch' };
  }
  const admission = input.registry.get(input.packet.relay.relayId);
  if (admission) {
    return { error: 'relay already admitted' };
  }
  input.registry.register(input.packet.relay);
  const node = new NexusRelayNode(input.packet.relay, input.identity, input.participantSecrets);
  const refusal = node.admitOperator(input.nowIso);
  if (refusal) {
    input.registry.updateStatus(input.packet.relay.relayId, 'REVOKED', 'evidence:nexus-relay/bootstrap-refused');
    return { error: refusal.message };
  }
  input.mesh.register(node);
  return node;
}