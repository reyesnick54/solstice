import { createHash } from 'node:crypto';

import type { RelayOperatorRecord, PrivacyPreservingPeerRecord } from './types.ts';

/**
 * Publishes minimum service records — no wallet addresses, contacts, or relationship graphs.
 */
export function peerServiceIdFromParticipant(participantSecret: string): string {
  return createHash('sha256').update(`nexus-peer|${participantSecret}`).digest('hex').slice(0, 32);
}

export function authenticatedEndpointDigest(endpoints: RelayOperatorRecord['endpoints']): string {
  return createHash('sha256')
    .update(JSON.stringify(endpoints.map((e) => ({ t: e.transport, h: e.host, p: e.port }))))
    .digest('hex');
}

export function buildPrivacyPreservingPeerRecord(
  relay: RelayOperatorRecord,
  participantSecret: string,
  expiresAt: string,
): PrivacyPreservingPeerRecord {
  return Object.freeze({
    peerServiceId: peerServiceIdFromParticipant(participantSecret),
    authenticatedEndpointDigest: authenticatedEndpointDigest(relay.endpoints),
    protocolVersion: relay.protocolVersions[0]!,
    jurisdictionRef: relay.jurisdictions[0] ?? 'UNSPECIFIED',
    expiresAt,
  });
}

export function discoverEligibleRelays(input: {
  readonly registry: readonly RelayOperatorRecord[];
  readonly jurisdictionRef: string;
  readonly nowIso: string;
  readonly includeStatuses?: readonly RelayOperatorRecord['operationalStatus'][];
}): readonly RelayOperatorRecord[] {
  const allowed = input.includeStatuses ?? (['ADMITTED'] as const);
  return Object.freeze(
    input.registry.filter(
      (relay) =>
        allowed.includes(relay.operationalStatus) &&
        relay.securityQualification !== 'DISQUALIFIED' &&
        relay.jurisdictions.includes(input.jurisdictionRef),
    ),
  );
}