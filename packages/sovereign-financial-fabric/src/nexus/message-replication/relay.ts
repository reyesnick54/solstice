import { verifyReplicationAcknowledgement } from './acknowledgement.ts';
import { verifyCiphertextIntegrity } from './commitment.ts';
import { isMessageExpired, recordSecureLocalDeletion } from './retention.ts';
import { ResourceExhaustionGuard } from './quotas.ts';
import type {
  EncryptedMessageObject,
  QuotaEnvelope,
  RelayReliabilitySnapshot,
  ReplicationStorageAcknowledgement,
} from './types.ts';

export type StoredReplica = {
  readonly message: EncryptedMessageObject;
  readonly ack: ReplicationStorageAcknowledgement;
  readonly storedAt: string;
};

export class SimulatedNexusRelay {
  readonly relayRef: string;
  private readonly store = new Map<string, StoredReplica>();
  private readonly guard: ResourceExhaustionGuard;
  private metrics = {
    accepted: 0,
    verified: 0,
    deliverySuccess: 0,
    latencySamples: [] as number[],
    replicaLoss: 0,
    repairs: 0,
    expirations: 0,
  };
  private unavailable = false;
  private corruptRefs = new Set<string>();
  private unauthorizedRetain = false;

  readonly operatorRef: string;

  constructor(relayRef: string, quota: QuotaEnvelope, operatorRef: string) {
    this.relayRef = relayRef;
    this.operatorRef = operatorRef;
    this.guard = new ResourceExhaustionGuard(quota, {
      objectCount: 0,
      byteCount: 0,
      replicationRequestsThisHour: 0,
      availabilityChallengesThisHour: 0,
      hourStartedAt: new Date(0).toISOString(),
    });
  }

  setUnavailable(flag: boolean): void {
    this.unavailable = flag;
  }

  corruptStorage(ref: string): void {
    this.corruptRefs.add(ref);
  }

  setUnauthorizedRetain(flag: boolean): void {
    this.unauthorizedRetain = flag;
  }

  acceptReplica(
    message: EncryptedMessageObject,
    ack: ReplicationStorageAcknowledgement,
    nowUtc: string,
  ): { readonly ok: boolean; readonly reason?: string } {
    if (this.unavailable) {
      return { ok: false, reason: 'RELAY_UNAVAILABLE' };
    }
    if (!verifyCiphertextIntegrity(message)) {
      return { ok: false, reason: 'INTEGRITY_FAILURE' };
    }
    if (!verifyReplicationAcknowledgement(ack, this.relayRef)) {
      return { ok: false, reason: 'INVALID_ACK' };
    }
    if (ack.encryptedMessageRef !== message.encryptedMessageRef) {
      return { ok: false, reason: 'ACK_MESSAGE_MISMATCH' };
    }
    const payloadBytes = Buffer.byteLength(message.encryptedPayload, 'utf8');
    const quotaViolation = this.guard.admitObject(payloadBytes, nowUtc);
    if (quotaViolation) {
      return { ok: false, reason: quotaViolation.code };
    }
    this.store.set(message.encryptedMessageRef, Object.freeze({ message, ack, storedAt: nowUtc }));
    this.metrics.accepted += 1;
    return { ok: true };
  }

  fetch(ref: string): EncryptedMessageObject | null {
    if (this.unavailable) {
      return null;
    }
    const entry = this.store.get(ref);
    if (!entry) {
      return null;
    }
    if (this.corruptRefs.has(ref)) {
      const tampered = {
        ...entry.message,
        encryptedPayload: `${entry.message.encryptedPayload}x`,
      };
      return tampered;
    }
    this.metrics.verified += 1;
    return entry.message;
  }

  processExpirations(nowUtc: string): readonly string[] {
    const purged: string[] = [];
    for (const [ref, entry] of this.store) {
      if (isMessageExpired(entry.message, nowUtc)) {
        if (!this.unauthorizedRetain) {
          this.store.delete(ref);
          recordSecureLocalDeletion(ref, nowUtc);
          purged.push(ref);
          this.metrics.expirations += 1;
        }
      }
    }
    return Object.freeze(purged);
  }

  recordDelivery(latencyMs: number): void {
    this.metrics.deliverySuccess += 1;
    this.metrics.latencySamples.push(latencyMs);
  }

  simulateReplicaLoss(): void {
    this.store.clear();
    this.metrics.replicaLoss += 1;
  }

  recordRepair(): void {
    this.metrics.repairs += 1;
  }

  inventory(): readonly EncryptedMessageObject[] {
    return Object.freeze([...this.store.values()].map((s) => s.message));
  }

  ackInventory(): readonly ReplicationStorageAcknowledgement[] {
    return Object.freeze([...this.store.values()].map((s) => s.ack));
  }

  reliabilitySnapshot(windowStartedAt: string, windowEndedAt: string): RelayReliabilitySnapshot {
    const samples = this.metrics.latencySamples;
    const sorted = [...samples].sort((a, b) => a - b);
    const p95 =
      sorted.length === 0
        ? null
        : sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? null;
    return Object.freeze({
      relayRef: this.relayRef,
      operatorRef: this.operatorRef,
      windowStartedAt,
      windowEndedAt,
      acceptedObjectCount: this.metrics.accepted,
      verifiedAvailabilityCount: this.metrics.verified,
      deliverySuccessCount: this.metrics.deliverySuccess,
      deliveryLatencyMsP95: p95,
      replicaLossCount: this.metrics.replicaLoss,
      replicationRepairCount: this.metrics.repairs,
      expirationProcessedCount: this.metrics.expirations,
      operationalUptimeRatio: this.unavailable ? 0.5 : 0.99,
    });
  }
}