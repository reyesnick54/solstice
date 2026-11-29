import type { QuotaEnvelope } from './types.ts';

export type QuotaViolation = {
  readonly code:
    | 'OBJECT_QUOTA'
    | 'BYTE_QUOTA'
    | 'REPLICATION_FLOOD'
    | 'PAYLOAD_TOO_LARGE'
    | 'AVAILABILITY_CHALLENGE_FLOOD'
    | 'SPAM';
  readonly message: string;
};

export type QuotaCounters = {
  readonly objectCount: number;
  readonly byteCount: number;
  readonly replicationRequestsThisHour: number;
  readonly availabilityChallengesThisHour: number;
  readonly hourStartedAt: string;
};

const MAX_PAYLOAD_BYTES_DEFAULT = 256_000;

export class ResourceExhaustionGuard {
  readonly quotas: QuotaEnvelope;
  counters: QuotaCounters;

  constructor(quotas: QuotaEnvelope, counters: QuotaCounters) {
    this.quotas = quotas;
    this.counters = counters;
  }

  admitObject(payloadBytes: number, nowUtc: string): QuotaViolation | null {
    this.rollHour(nowUtc);
    if (payloadBytes > MAX_PAYLOAD_BYTES_DEFAULT) {
      return { code: 'PAYLOAD_TOO_LARGE', message: 'encrypted payload exceeds bounded size' };
    }
    if (this.counters.objectCount >= this.quotas.maxObjects) {
      return { code: 'OBJECT_QUOTA', message: 'per-identity storage object quota exceeded' };
    }
    if (this.counters.byteCount + payloadBytes > this.quotas.maxBytes) {
      return { code: 'BYTE_QUOTA', message: 'per-identity storage byte quota exceeded' };
    }
    this.counters = {
      ...this.counters,
      objectCount: this.counters.objectCount + 1,
      byteCount: this.counters.byteCount + payloadBytes,
    };
    return null;
  }

  admitReplicationRequest(nowUtc: string): QuotaViolation | null {
    this.rollHour(nowUtc);
    if (this.counters.replicationRequestsThisHour >= this.quotas.maxReplicationRequestsPerHour) {
      return { code: 'REPLICATION_FLOOD', message: 'excessive replication requests' };
    }
    this.counters = {
      ...this.counters,
      replicationRequestsThisHour: this.counters.replicationRequestsThisHour + 1,
    };
    return null;
  }

  admitAvailabilityChallenge(nowUtc: string): QuotaViolation | null {
    this.rollHour(nowUtc);
    if (this.counters.availabilityChallengesThisHour >= this.quotas.maxReplicationRequestsPerHour) {
      return { code: 'AVAILABILITY_CHALLENGE_FLOOD', message: 'repeated availability challenges' };
    }
    this.counters = {
      ...this.counters,
      availabilityChallengesThisHour: this.counters.availabilityChallengesThisHour + 1,
    };
    return null;
  }

  countersSnapshot(): QuotaCounters {
    return Object.freeze({ ...this.counters });
  }

  private rollHour(nowUtc: string): void {
    const elapsed = Date.parse(nowUtc) - Date.parse(this.counters.hourStartedAt);
    if (elapsed >= 3_600_000) {
      this.counters = Object.freeze({
        objectCount: this.counters.objectCount,
        byteCount: this.counters.byteCount,
        replicationRequestsThisHour: 0,
        availabilityChallengesThisHour: 0,
        hourStartedAt: nowUtc,
      });
    }
  }
}