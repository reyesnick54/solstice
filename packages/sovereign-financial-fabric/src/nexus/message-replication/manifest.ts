import { randomBytes } from 'node:crypto';

import { classifyAvailability } from './availability.ts';
import { manifestIntegrityCommitment } from './commitment.ts';
import type {
  EncryptedAvailabilityManifest,
  EncryptedMessageObject,
  ReplicationPolicy,
  ReplicationStorageAcknowledgement,
} from './types.ts';

export function buildEncryptedAvailabilityManifest(input: {
  readonly message: EncryptedMessageObject;
  readonly policy: ReplicationPolicy;
  readonly eligibleReplicaRefs: readonly string[];
  readonly storageAcknowledgements: readonly ReplicationStorageAcknowledgement[];
  readonly lastVerificationAt: string | null;
  readonly manifestExpiresAt: string | null;
  readonly liveReplicaCount: number;
  readonly nowUtc: string;
}): EncryptedAvailabilityManifest {
  const availabilityClassification = classifyAvailability({
    message: input.message,
    manifest: null,
    policy: input.policy,
    liveReplicaCount: input.liveReplicaCount,
    nowUtc: input.nowUtc,
  });
  const manifestRef = `nexus-avail:${randomBytes(8).toString('hex')}`;
  const integrityCommitment = manifestIntegrityCommitment({
    encryptedMessageRef: input.message.encryptedMessageRef,
    replicationPolicyRef: input.policy.policyRef,
    eligibleReplicaRefs: input.eligibleReplicaRefs,
    storageAcknowledgements: input.storageAcknowledgements,
    availabilityClassification,
  });
  return Object.freeze({
    manifestRef,
    encryptedMessageRef: input.message.encryptedMessageRef,
    replicationPolicyRef: input.policy.policyRef,
    eligibleReplicaRefs: Object.freeze([...input.eligibleReplicaRefs]),
    storageAcknowledgements: Object.freeze([...input.storageAcknowledgements]),
    lastVerificationAt: input.lastVerificationAt,
    manifestExpiresAt: input.manifestExpiresAt,
    availabilityClassification,
    integrityCommitment,
  });
}