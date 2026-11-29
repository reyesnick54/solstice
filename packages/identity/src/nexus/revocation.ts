import type { UtcInstant } from '../../../domain/src/time.ts';

export const DEFAULT_REVOCATION_CACHE_TTL_MS = 60_000 as const;
export const SENSITIVE_OPERATION_MAX_REVOCATION_STALENESS_MS = 30_000 as const;

export type RevocationRecord = {
  readonly targetRef: string;
  readonly kind: 'COMMUNICATION_KEY' | 'DEVICE_CREDENTIAL' | 'SEI_IDENTITY';
  readonly revokedAt: UtcInstant;
  readonly reasonCode: string;
};

export class SeiRevocationRegistry {
  readonly #records = new Map<string, RevocationRecord>();
  readonly #fetchedAt = new Map<string, number>();

  publish(record: RevocationRecord): RevocationRecord {
    const frozen = Object.freeze({ ...record });
    this.#records.set(record.targetRef, frozen);
    this.#fetchedAt.set(record.targetRef, Date.now());
    return frozen;
  }

  isRevoked(targetRef: string): boolean {
    return this.#records.has(targetRef);
  }

  getFresh(targetRef: string, maxAgeMs: number, nowMs: number): RevocationRecord | null {
    const record = this.#records.get(targetRef);
    if (!record) {
      this.#fetchedAt.set(targetRef, nowMs);
      return null;
    }
    const fetched = this.#fetchedAt.get(targetRef) ?? 0;
    if (nowMs - fetched > maxAgeMs) {
      return null;
    }
    return record;
  }

  failClosedIfStale(input: {
    readonly targetRef: string;
    readonly sensitive: boolean;
    readonly nowMs: number;
  }): { readonly ok: true; readonly revoked: boolean } | { readonly ok: false; readonly code: 'REVOCATION_STALE' } {
    const maxAge = input.sensitive ? SENSITIVE_OPERATION_MAX_REVOCATION_STALENESS_MS : DEFAULT_REVOCATION_CACHE_TTL_MS;
    const fresh = this.getFresh(input.targetRef, maxAge, input.nowMs);
    if (fresh === null && this.#records.has(input.targetRef)) {
      return { ok: false, code: 'REVOCATION_STALE' };
    }
    if (fresh === null) {
      return { ok: true, revoked: false };
    }
    return { ok: true, revoked: true };
  }
}