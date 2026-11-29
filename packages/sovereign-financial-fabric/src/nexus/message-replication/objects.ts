import { randomBytes } from 'node:crypto';

import { NEXUS_ENCRYPTED_MESSAGE_PROTOCOL_VERSION } from './constants.ts';
import { ciphertextIntegrityCommitment, deriveEncryptedMessageRef } from './commitment.ts';
import type { RetentionPolicyKind } from './constants.ts';
import type { EncryptedMessageObject, NexusRoutingMetadata } from './types.ts';

export type BuildEncryptedMessageInput = {
  readonly encryptedPayload: string;
  readonly routing: NexusRoutingMetadata;
  readonly createdAt: string;
  readonly expiresAt: string | null;
  readonly retentionClassification: RetentionPolicyKind;
  readonly replicationPolicyRef: string;
  readonly senderSequence: string;
  readonly economicDedupKey?: string | null;
  readonly transportNonce?: string;
};

export function buildEncryptedMessageObject(input: BuildEncryptedMessageInput): EncryptedMessageObject {
  const transportNonce = input.transportNonce ?? randomBytes(16).toString('hex');
  const encryptedMessageRef = deriveEncryptedMessageRef({
    transportNonce,
    createdAt: input.createdAt,
    senderSequence: input.senderSequence,
    recipientInboxRef: input.routing.recipientInboxRef,
  });
  const integrity = ciphertextIntegrityCommitment(input.encryptedPayload, transportNonce);
  const deliveryStateRef = `delivery:${encryptedMessageRef.slice(0, 24)}`;
  return Object.freeze({
    protocolVersion: NEXUS_ENCRYPTED_MESSAGE_PROTOCOL_VERSION,
    encryptedMessageRef,
    ciphertextIntegrityCommitment: integrity,
    routing: input.routing,
    createdAt: input.createdAt,
    expiresAt: input.expiresAt,
    encryptedPayload: input.encryptedPayload,
    retentionClassification: input.retentionClassification,
    replicationPolicyRef: input.replicationPolicyRef,
    deliveryStateRef,
    senderSequence: input.senderSequence,
    transportNonce,
    economicDedupKey: input.economicDedupKey ?? null,
  });
}

/** Plaintext must never be hashed into public identifiers. */
export function rejectPlaintextDerivedMessageRef(_plaintextSample: string): never {
  throw new TypeError('encrypted message references must not be derived from predictable plaintext');
}