import type { UtcInstant } from '@solstice/domain';

import type { ApplicationObjectIdentity } from '../application/application-object.ts';
import type { ReyBeamEnvelopeDigest, ReyBeamObjectKey } from '../ids.ts';

/**
 * Delivery identity for durable deduplication: same {@link ReyBeamObjectKey} and
 * {@link ReyBeamEnvelopeDigest} denote one logical object envelope.
 */
export type ReyBeamDedupIdentity = Readonly<{
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
}>;

export type ReyBeamObjectTombstoneReason = 'spent' | 'expired';

export type ReyBeamObjectTombstone = Readonly<{
  readonly object_key: ReyBeamObjectKey;
  readonly reason: ReyBeamObjectTombstoneReason;
  /** Digest bound when the tombstone was written (audit); admission still keys on object_key only. */
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly tombstoned_at: UtcInstant;
}>;

export type ReyBeamProcessedObjectRecord = Readonly<{
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly processed_at: UtcInstant;
}>;

export type ReyBeamDedupAdmission =
  | Readonly<{ readonly outcome: 'admit' }>
  | Readonly<{ readonly outcome: 'duplicate' }>
  | Readonly<{
      readonly outcome: 'tombstoned';
      readonly reason: ReyBeamObjectTombstoneReason;
    }>
  | Readonly<{
      readonly outcome: 'digest_conflict';
      readonly existing_digest: ReyBeamEnvelopeDigest;
    }>;

export type ReyBeamIdempotentDeliveryDisposition = 'processed' | 'duplicate' | 'ignored_tombstone';

export class ReyBeamDedupDigestConflictError extends Error {
  readonly code = 'REYBEAM_DEDUP_DIGEST_CONFLICT' as const;
  readonly object_key: ReyBeamObjectKey;
  readonly attempted_digest: ReyBeamEnvelopeDigest;
  readonly existing_digest: ReyBeamEnvelopeDigest;

  constructor(
    object_key: ReyBeamObjectKey,
    attempted_digest: ReyBeamEnvelopeDigest,
    existing_digest: ReyBeamEnvelopeDigest,
  ) {
    super(
      `reybeam dedup digest conflict for object_key ${String(object_key)}: ` +
        `existing ${String(existing_digest)} vs attempted ${String(attempted_digest)}`,
    );
    this.name = 'ReyBeamDedupDigestConflictError';
    this.object_key = object_key;
    this.attempted_digest = attempted_digest;
    this.existing_digest = existing_digest;
  }
}

/**
 * Port for durable dedup state. PostgreSQL and crash-recovery adapters live in
 * `packages/persistence`; this package supplies pure domain logic only.
 */
export type ReyBeamDedupClaimProcessedOutcome =
  | Readonly<{ readonly outcome: 'claimed' }>
  | Readonly<{ readonly outcome: 'duplicate' }>
  | Readonly<{ readonly outcome: 'tombstoned'; readonly reason: ReyBeamObjectTombstoneReason }>
  | Readonly<{
      readonly outcome: 'digest_conflict';
      readonly existing_digest: ReyBeamEnvelopeDigest;
    }>;

export interface ReyBeamDedupStore {
  getProcessedRecord(object_key: ReyBeamObjectKey): ReyBeamProcessedObjectRecord | undefined;
  getTombstone(object_key: ReyBeamObjectKey): ReyBeamObjectTombstone | undefined;
  putProcessedRecord(record: ReyBeamProcessedObjectRecord): void;
  putTombstone(tombstone: ReyBeamObjectTombstone): void;
  /**
   * Atomically reserve processed admission for an object_key (in-memory and persistence adapters).
   * Call {@link releaseProcessedClaim} if downstream handling fails after a successful claim.
   */
  claimProcessedRecord(record: ReyBeamProcessedObjectRecord): ReyBeamDedupClaimProcessedOutcome;
  releaseProcessedClaim(object_key: ReyBeamObjectKey, envelope_digest: ReyBeamEnvelopeDigest): void;
}

export function dedupIdentityFromApplication(
  identity: ApplicationObjectIdentity,
): ReyBeamDedupIdentity {
  return Object.freeze({
    object_key: identity.object_key,
    envelope_digest: identity.envelope_digest,
  });
}

export function evaluateObjectDelivery(
  store: ReyBeamDedupStore,
  identity: ReyBeamDedupIdentity,
): ReyBeamDedupAdmission {
  const tombstone = store.getTombstone(identity.object_key);
  if (tombstone) {
    return Object.freeze({
      outcome: 'tombstoned',
      reason: tombstone.reason,
    });
  }

  const existing = store.getProcessedRecord(identity.object_key);
  if (!existing) {
    return Object.freeze({ outcome: 'admit' });
  }

  if (existing.envelope_digest === identity.envelope_digest) {
    return Object.freeze({ outcome: 'duplicate' });
  }

  return Object.freeze({
    outcome: 'digest_conflict',
    existing_digest: existing.envelope_digest,
  });
}

export function commitObjectProcessed(
  store: ReyBeamDedupStore,
  identity: ReyBeamDedupIdentity,
  processed_at: UtcInstant,
): ReyBeamProcessedObjectRecord {
  const record = Object.freeze({
    object_key: identity.object_key,
    envelope_digest: identity.envelope_digest,
    processed_at,
  });
  store.putProcessedRecord(record);
  return record;
}

export type TombstoneObjectKeyInput = Readonly<{
  object_key: ReyBeamObjectKey;
  envelope_digest: ReyBeamEnvelopeDigest;
  reason: ReyBeamObjectTombstoneReason;
  tombstoned_at: UtcInstant;
}>;

/**
 * Records that an object_key must not be processed again (spent or expired).
 * Late duplicates — even with the same envelope digest — are rejected at admission.
 */
export function tombstoneObjectKey(
  store: ReyBeamDedupStore,
  input: TombstoneObjectKeyInput,
): ReyBeamObjectTombstone {
  const tombstone = Object.freeze({
    object_key: input.object_key,
    envelope_digest: input.envelope_digest,
    reason: input.reason,
    tombstoned_at: input.tombstoned_at,
  });
  store.putTombstone(tombstone);
  return tombstone;
}

export function withIdempotentObjectDelivery<T>(
  store: ReyBeamDedupStore,
  identity: ReyBeamDedupIdentity,
  processed_at: UtcInstant,
  handler: () => T,
): Readonly<{ readonly disposition: ReyBeamIdempotentDeliveryDisposition; readonly value?: T }> {
  const claim = store.claimProcessedRecord(
    Object.freeze({
      object_key: identity.object_key,
      envelope_digest: identity.envelope_digest,
      processed_at,
    }),
  );
  if (claim.outcome === 'tombstoned') {
    return Object.freeze({ disposition: 'ignored_tombstone' });
  }
  if (claim.outcome === 'duplicate') {
    return Object.freeze({ disposition: 'duplicate' });
  }
  if (claim.outcome === 'digest_conflict') {
    throw new ReyBeamDedupDigestConflictError(
      identity.object_key,
      identity.envelope_digest,
      claim.existing_digest,
    );
  }

  try {
    const value = handler();
    return Object.freeze({ disposition: 'processed', value });
  } catch (error) {
    store.releaseProcessedClaim(identity.object_key, identity.envelope_digest);
    throw error;
  }
}

export async function withIdempotentObjectDeliveryAsync<T>(
  store: ReyBeamDedupStore,
  identity: ReyBeamDedupIdentity,
  processed_at: UtcInstant,
  handler: () => T | Promise<T>,
): Promise<Readonly<{ readonly disposition: ReyBeamIdempotentDeliveryDisposition; readonly value?: T }>> {
  const claim = store.claimProcessedRecord(
    Object.freeze({
      object_key: identity.object_key,
      envelope_digest: identity.envelope_digest,
      processed_at,
    }),
  );
  if (claim.outcome === 'tombstoned') {
    return Object.freeze({ disposition: 'ignored_tombstone' });
  }
  if (claim.outcome === 'duplicate') {
    return Object.freeze({ disposition: 'duplicate' });
  }
  if (claim.outcome === 'digest_conflict') {
    throw new ReyBeamDedupDigestConflictError(
      identity.object_key,
      identity.envelope_digest,
      claim.existing_digest,
    );
  }

  try {
    const value = await handler();
    return Object.freeze({ disposition: 'processed', value });
  } catch (error) {
    store.releaseProcessedClaim(identity.object_key, identity.envelope_digest);
    throw error;
  }
}

export type InMemoryReyBeamDedupSnapshot = Readonly<{
  readonly processed: readonly ReyBeamProcessedObjectRecord[];
  readonly tombstones: readonly ReyBeamObjectTombstone[];
}>;

export type InMemoryReyBeamDedupStore = ReyBeamDedupStore & {
  snapshot(): InMemoryReyBeamDedupSnapshot;
  restore(snapshot: InMemoryReyBeamDedupSnapshot): void;
};

export function createInMemoryReyBeamDedupStore(): InMemoryReyBeamDedupStore {
  const processed = new Map<string, ReyBeamProcessedObjectRecord>();
  const tombstones = new Map<string, ReyBeamObjectTombstone>();

  const keyOf = (object_key: ReyBeamObjectKey): string => String(object_key);

  const claimProcessedRecord = (record: ReyBeamProcessedObjectRecord): ReyBeamDedupClaimProcessedOutcome => {
    const tombstone = tombstones.get(keyOf(record.object_key));
    if (tombstone) {
      return Object.freeze({ outcome: 'tombstoned', reason: tombstone.reason });
    }
    const existing = processed.get(keyOf(record.object_key));
    if (existing) {
      if (existing.envelope_digest === record.envelope_digest) {
        return Object.freeze({ outcome: 'duplicate' });
      }
      return Object.freeze({
        outcome: 'digest_conflict',
        existing_digest: existing.envelope_digest,
      });
    }
    processed.set(keyOf(record.object_key), record);
    return Object.freeze({ outcome: 'claimed' });
  };

  return {
    getProcessedRecord(object_key) {
      return processed.get(keyOf(object_key));
    },
    getTombstone(object_key) {
      return tombstones.get(keyOf(object_key));
    },
    putProcessedRecord(record) {
      const claim = claimProcessedRecord(record);
      if (claim.outcome === 'digest_conflict') {
        throw new ReyBeamDedupDigestConflictError(
          record.object_key,
          record.envelope_digest,
          claim.existing_digest,
        );
      }
      if (claim.outcome !== 'claimed' && claim.outcome !== 'duplicate') {
        return;
      }
    },
    claimProcessedRecord,
    releaseProcessedClaim(object_key, envelope_digest) {
      const key = keyOf(object_key);
      const existing = processed.get(key);
      if (existing && existing.envelope_digest === envelope_digest) {
        processed.delete(key);
      }
    },
    putTombstone(tombstone) {
      tombstones.set(keyOf(tombstone.object_key), tombstone);
    },
    snapshot() {
      return Object.freeze({
        processed: Object.freeze([...processed.values()].sort((a, b) => keyOf(a.object_key).localeCompare(keyOf(b.object_key)))),
        tombstones: Object.freeze([...tombstones.values()].sort((a, b) => keyOf(a.object_key).localeCompare(keyOf(b.object_key)))),
      });
    },
    restore(snapshot) {
      processed.clear();
      tombstones.clear();
      for (const record of snapshot.processed) {
        processed.set(keyOf(record.object_key), record);
      }
      for (const tombstone of snapshot.tombstones) {
        tombstones.set(keyOf(tombstone.object_key), tombstone);
      }
    },
  };
}