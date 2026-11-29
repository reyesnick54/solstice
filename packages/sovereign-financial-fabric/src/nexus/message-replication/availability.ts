import type { AvailabilityClassification } from './constants.ts';
import { DEFAULT_REPLICATION_TARGET } from './constants.ts';
import type { EncryptedAvailabilityManifest, EncryptedMessageObject, ReplicationPolicy } from './types.ts';

export function classifyAvailability(input: {
  readonly message: EncryptedMessageObject;
  readonly manifest: EncryptedAvailabilityManifest | null;
  readonly policy: ReplicationPolicy;
  readonly liveReplicaCount: number;
  readonly nowUtc: string;
}): AvailabilityClassification {
  if (input.message.expiresAt && input.message.expiresAt <= input.nowUtc) {
    return 'EXPIRED';
  }
  if (input.message.expiresAt) {
    const msToExpiry = Date.parse(input.message.expiresAt) - Date.parse(input.nowUtc);
    if (msToExpiry > 0 && msToExpiry < 86_400_000) {
      return 'EXPIRATION_PENDING';
    }
  }
  if (input.liveReplicaCount === 0) {
    return 'UNAVAILABLE';
  }
  if (input.liveReplicaCount === 1 && input.policy.targetReplicaCount > 1) {
    return 'DEGRADED';
  }
  if (input.liveReplicaCount < input.policy.targetReplicaCount) {
    if (input.manifest && input.manifest.storageAcknowledgements.length < input.policy.targetReplicaCount) {
      return 'REPLICATION_PENDING';
    }
    return 'DEGRADED';
  }
  if (input.liveReplicaCount >= (input.policy.targetReplicaCount || DEFAULT_REPLICATION_TARGET)) {
    return 'REDUNDANCY_TARGET_MET';
  }
  return 'LOCAL_ONLY';
}

export function needsReplicationRepair(input: {
  readonly classification: AvailabilityClassification;
  readonly messageExpired: boolean;
  readonly messageRevoked: boolean;
}): boolean {
  if (input.messageExpired || input.messageRevoked) {
    return false;
  }
  return input.classification === 'DEGRADED' || input.classification === 'REPLICATION_PENDING';
}