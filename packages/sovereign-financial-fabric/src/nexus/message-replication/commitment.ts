import { nexusDomainHash } from './hash.ts';
import type { EncryptedMessageObject, ReplicationStorageAcknowledgement } from './types.ts';

export function ciphertextIntegrityCommitment(encryptedPayload: string, transportNonce: string): string {
  return nexusDomainHash('SFF_NEXUS_ENCRYPTED_MESSAGE_OBJECT_V1', {
    kind: 'CIPHERTEXT_INTEGRITY',
    encryptedPayload,
    transportNonce,
  });
}

export function verifyCiphertextIntegrity(message: EncryptedMessageObject): boolean {
  const expected = ciphertextIntegrityCommitment(message.encryptedPayload, message.transportNonce);
  return expected === message.ciphertextIntegrityCommitment;
}

export function deriveEncryptedMessageRef(input: {
  readonly transportNonce: string;
  readonly createdAt: string;
  readonly senderSequence: string;
  readonly recipientInboxRef: string;
}): string {
  const digest = nexusDomainHash('SFF_NEXUS_ENCRYPTED_MESSAGE_OBJECT_V1', {
    kind: 'MESSAGE_REF',
    transportNonce: input.transportNonce,
    createdAt: input.createdAt,
    senderSequence: input.senderSequence,
    recipientInboxRef: input.recipientInboxRef,
  });
  return `nexus-enc:${digest}`;
}

export function manifestIntegrityCommitment(manifest: {
  readonly encryptedMessageRef: string;
  readonly replicationPolicyRef: string;
  readonly eligibleReplicaRefs: readonly string[];
  readonly storageAcknowledgements: readonly ReplicationStorageAcknowledgement[];
  readonly availabilityClassification: string;
}): string {
  return nexusDomainHash('SFF_NEXUS_AVAILABILITY_MANIFEST_V1', {
    encryptedMessageRef: manifest.encryptedMessageRef,
    replicationPolicyRef: manifest.replicationPolicyRef,
    eligibleReplicaRefs: [...manifest.eligibleReplicaRefs].sort(),
    ackRefs: manifest.storageAcknowledgements.map((a) => a.ackRef).sort(),
    availabilityClassification: manifest.availabilityClassification,
  });
}