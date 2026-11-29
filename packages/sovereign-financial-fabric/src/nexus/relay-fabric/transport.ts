import { createHash } from 'node:crypto';

import type { RelayEnvelope } from './envelope.ts';

/**
 * Simulation transport record — production candidate binds libp2p QUIC/TLS; no custom crypto primitives here.
 */
export type SimulatedTransportSession = {
  readonly sessionId: string;
  readonly protocolNegotiated: string;
  readonly encrypted: true;
  readonly establishedAt: string;
};

export function negotiateTransportProtocol(
  clientVersions: readonly string[],
  relayVersions: readonly string[],
): string | null {
  for (const version of clientVersions) {
    if (relayVersions.includes(version)) {
      return version;
    }
  }
  return null;
}

export function openSimulatedEncryptedSession(input: {
  readonly participantServiceRef: string;
  readonly relayId: string;
  readonly negotiatedProtocol: string;
  readonly nowIso: string;
}): SimulatedTransportSession {
  const sessionId = createHash('sha256')
    .update(`session|${input.participantServiceRef}|${input.relayId}|${input.negotiatedProtocol}`)
    .digest('hex')
    .slice(0, 24);
  return Object.freeze({
    sessionId,
    protocolNegotiated: input.negotiatedProtocol,
    encrypted: true,
    establishedAt: input.nowIso,
  });
}

export type TransportFrame = {
  readonly frameId: string;
  readonly envelope: RelayEnvelope;
  readonly hopRelayId: string;
  readonly ttl: number;
};

export function wrapTransportFrame(envelope: RelayEnvelope, hopRelayId: string, ttl = 8): TransportFrame {
  const frameId = createHash('sha256').update(`${hopRelayId}|${envelope.envelopeId}|${ttl}`).digest('hex');
  return Object.freeze({ frameId, envelope, hopRelayId, ttl });
}