import { verifyCiphertextIntegrity } from './commitment.ts';
import { isMessageExpired } from './retention.ts';
import type { EncryptedMessageObject, ReplicationStorageAcknowledgement } from './types.ts';

export type PartitionInventory = {
  readonly relayRef: string;
  readonly objects: readonly EncryptedMessageObject[];
  readonly acks: readonly ReplicationStorageAcknowledgement[];
};

export type PartitionReconciliationResult = {
  readonly mergedObjects: readonly EncryptedMessageObject[];
  readonly duplicateEnvelopes: readonly string[];
  readonly missingObjectRefs: readonly string[];
  readonly expiredSkipped: readonly string[];
  readonly authoritativeMlsEpoch: string | null;
};

export function reconcilePartitionedInventories(
  partitions: readonly PartitionInventory[],
  nowUtc: string,
  authoritativeMlsEpoch: string | null,
): PartitionReconciliationResult {
  const byRef = new Map<string, EncryptedMessageObject>();
  const duplicateEnvelopes: string[] = [];
  const expiredSkipped: string[] = [];

  for (const part of partitions) {
    for (const obj of part.objects) {
      if (isMessageExpired(obj, nowUtc)) {
        expiredSkipped.push(obj.encryptedMessageRef);
        continue;
      }
      if (!verifyCiphertextIntegrity(obj)) {
        continue;
      }
      const existing = byRef.get(obj.encryptedMessageRef);
      if (existing) {
        if (existing.encryptedPayload !== obj.encryptedPayload) {
          duplicateEnvelopes.push(obj.encryptedMessageRef);
        }
        continue;
      }
      byRef.set(obj.encryptedMessageRef, obj);
    }
  }

  const allAckRefs = new Set<string>();
  for (const part of partitions) {
    for (const ack of part.acks) {
      allAckRefs.add(ack.encryptedMessageRef);
    }
  }
  const missingObjectRefs: string[] = [];
  for (const ref of allAckRefs) {
    if (!byRef.has(ref)) {
      missingObjectRefs.push(ref);
    }
  }

  return Object.freeze({
    mergedObjects: Object.freeze([...byRef.values()]),
    duplicateEnvelopes: Object.freeze(duplicateEnvelopes),
    missingObjectRefs: Object.freeze(missingObjectRefs),
    expiredSkipped: Object.freeze(expiredSkipped),
    authoritativeMlsEpoch,
  });
}