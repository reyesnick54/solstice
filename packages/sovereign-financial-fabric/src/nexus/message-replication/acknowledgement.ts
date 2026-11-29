import { createHmac, randomBytes } from 'node:crypto';

import { nexusDomainHash } from './hash.ts';
import type { ReplicationStorageAcknowledgement } from './types.ts';

function relaySigningKey(relayRef: string): string {
  return createHmac('sha256', 'sunrey-nexus-relay-simulation-seed-v1')
    .update(relayRef)
    .digest('hex');
}

export function signReplicationAcknowledgement(input: {
  readonly encryptedMessageRef: string;
  readonly relayRef: string;
  readonly retentionPolicyRef: string;
  readonly acknowledgedAt: string;
}): ReplicationStorageAcknowledgement {
  const payload = {
    encryptedMessageRef: input.encryptedMessageRef,
    relayRef: input.relayRef,
    retentionPolicyRef: input.retentionPolicyRef,
    acknowledgedAt: input.acknowledgedAt,
    attestationKind: 'STORAGE_ACCEPTED' as const,
  };
  const ackRef = nexusDomainHash('SFF_NEXUS_REPLICATION_ACK_V1', {
    ...payload,
    ackNonce: randomBytes(8).toString('hex'),
  });
  const signatureHex = createHmac('sha256', relaySigningKey(input.relayRef))
    .update(
      nexusDomainHash('SFF_NEXUS_REPLICATION_ACK_V1', {
        ackRef,
        ...payload,
      }),
    )
    .digest('hex');
  return Object.freeze({
    ackRef,
    encryptedMessageRef: input.encryptedMessageRef,
    relayRef: input.relayRef,
    retentionPolicyRef: input.retentionPolicyRef,
    acknowledgedAt: input.acknowledgedAt,
    signatureHex,
    attestationKind: 'STORAGE_ACCEPTED',
  });
}

export function verifyReplicationAcknowledgement(
  ack: ReplicationStorageAcknowledgement,
  relayRef: string,
): boolean {
  if (ack.relayRef !== relayRef) {
    return false;
  }
  const expected = createHmac('sha256', relaySigningKey(relayRef))
    .update(
      nexusDomainHash('SFF_NEXUS_REPLICATION_ACK_V1', {
        ackRef: ack.ackRef,
        encryptedMessageRef: ack.encryptedMessageRef,
        relayRef: ack.relayRef,
        retentionPolicyRef: ack.retentionPolicyRef,
        acknowledgedAt: ack.acknowledgedAt,
        attestationKind: ack.attestationKind,
      }),
    )
    .digest('hex');
  return expected === ack.signatureHex;
}