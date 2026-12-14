/**
 * In-memory durable port fakes for unit tests. Not for production persistence
 * (adapters belong in packages/persistence).
 */

import type { ReyBeamEnvelopeDigest, ReyBeamObjectKey } from '../ids.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';

import type {
  DedupIndex,
  InboxStore,
  OutboxStore,
  PendingReceiptStore,
  QuarantineStore,
} from './ports.ts';
import type {
  ReyBeamDedupRecord,
  ReyBeamInboxEntry,
  ReyBeamOutboxEntry,
  ReyBeamQuarantineEntry,
} from './types.ts';

function envelopeIdentityKey(
  object_key: ReyBeamObjectKey,
  envelope_digest: ReyBeamEnvelopeDigest,
): string {
  return `${object_key}\u0000${envelope_digest}`;
}

function objectIdentityFromEntry(entry: ReyBeamInboxEntry | ReyBeamOutboxEntry): {
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
} {
  return {
    object_key: entry.object.object_key,
    envelope_digest: entry.object.envelope_digest,
  };
}

export class InMemoryDedupIndex implements DedupIndex {
  private readonly rows = new Map<string, ReyBeamDedupRecord>();

  async tryRecord(record: ReyBeamDedupRecord): Promise<'recorded' | 'duplicate'> {
    const key = envelopeIdentityKey(record.object_key, record.envelope_digest);
    if (this.rows.has(key)) {
      return 'duplicate';
    }
    this.rows.set(key, Object.freeze({ ...record }));
    return 'recorded';
  }

  async has(
    object_key: ReyBeamObjectKey,
    envelope_digest: ReyBeamEnvelopeDigest,
  ): Promise<boolean> {
    return this.rows.has(envelopeIdentityKey(object_key, envelope_digest));
  }

  async get(
    object_key: ReyBeamObjectKey,
    envelope_digest: ReyBeamEnvelopeDigest,
  ): Promise<ReyBeamDedupRecord | undefined> {
    return this.rows.get(envelopeIdentityKey(object_key, envelope_digest));
  }
}

export class InMemoryInboxStore implements InboxStore {
  private readonly rows = new Map<string, ReyBeamInboxEntry>();

  async put(entry: ReyBeamInboxEntry): Promise<void> {
    const { object_key, envelope_digest } = objectIdentityFromEntry(entry);
    this.rows.set(
      envelopeIdentityKey(object_key, envelope_digest),
      Object.freeze({
        object: entry.object,
        recorded_at: entry.recorded_at,
      }),
    );
  }

  async get(
    object_key: ReyBeamObjectKey,
    envelope_digest: ReyBeamEnvelopeDigest,
  ): Promise<ReyBeamInboxEntry | undefined> {
    return this.rows.get(envelopeIdentityKey(object_key, envelope_digest));
  }

  async list(): Promise<readonly ReyBeamInboxEntry[]> {
    return [...this.rows.values()];
  }
}

export class InMemoryOutboxStore implements OutboxStore {
  private readonly rows = new Map<string, ReyBeamOutboxEntry>();

  async put(entry: ReyBeamOutboxEntry): Promise<void> {
    const { object_key, envelope_digest } = objectIdentityFromEntry(entry);
    this.rows.set(
      envelopeIdentityKey(object_key, envelope_digest),
      Object.freeze({
        object: entry.object,
        transport_attempt: entry.transport_attempt,
        enqueued_at: entry.enqueued_at,
      }),
    );
  }

  async get(
    object_key: ReyBeamObjectKey,
    envelope_digest: ReyBeamEnvelopeDigest,
  ): Promise<ReyBeamOutboxEntry | undefined> {
    return this.rows.get(envelopeIdentityKey(object_key, envelope_digest));
  }

  async list(): Promise<readonly ReyBeamOutboxEntry[]> {
    return [...this.rows.values()];
  }

  async remove(
    object_key: ReyBeamObjectKey,
    envelope_digest: ReyBeamEnvelopeDigest,
  ): Promise<boolean> {
    return this.rows.delete(envelopeIdentityKey(object_key, envelope_digest));
  }
}

export class InMemoryPendingReceiptStore implements PendingReceiptStore {
  private readonly byReceiptId = new Map<string, ScopedReceipt>();
  private readonly byObjectKey = new Map<string, Set<string>>();

  async put(receipt: ScopedReceipt): Promise<void> {
    this.byReceiptId.set(receipt.receipt_id, receipt);
    const bucket = this.byObjectKey.get(receipt.object_key) ?? new Set<string>();
    bucket.add(receipt.receipt_id);
    this.byObjectKey.set(receipt.object_key, bucket);
  }

  async get(receipt_id: string): Promise<ScopedReceipt | undefined> {
    return this.byReceiptId.get(receipt_id);
  }

  async listByObjectKey(object_key: string): Promise<readonly ScopedReceipt[]> {
    const ids = this.byObjectKey.get(object_key);
    if (ids === undefined) {
      return [];
    }
    return [...ids]
      .map((id) => this.byReceiptId.get(id))
      .filter((row): row is ScopedReceipt => row !== undefined);
  }

  async remove(receipt_id: string): Promise<boolean> {
    const existing = this.byReceiptId.get(receipt_id);
    if (existing === undefined) {
      return false;
    }
    this.byReceiptId.delete(receipt_id);
    const bucket = this.byObjectKey.get(existing.object_key);
    if (bucket !== undefined) {
      bucket.delete(receipt_id);
      if (bucket.size === 0) {
        this.byObjectKey.delete(existing.object_key);
      }
    }
    return true;
  }
}

export class InMemoryQuarantineStore implements QuarantineStore {
  private readonly rows = new Map<string, ReyBeamQuarantineEntry>();

  async record(entry: ReyBeamQuarantineEntry): Promise<void> {
    this.rows.set(entry.quarantine_id, Object.freeze({ ...entry }));
  }

  async get(quarantine_id: string): Promise<ReyBeamQuarantineEntry | undefined> {
    return this.rows.get(quarantine_id);
  }

  async list(): Promise<readonly ReyBeamQuarantineEntry[]> {
    return [...this.rows.values()];
  }
}

export type InMemoryReyBeamDurableStores = Readonly<{
  dedup: InMemoryDedupIndex;
  inbox: InMemoryInboxStore;
  outbox: InMemoryOutboxStore;
  pendingReceipts: InMemoryPendingReceiptStore;
  quarantine: InMemoryQuarantineStore;
}>;

/** Test helper that satisfies every Wave 1 durable port interface. */
export function createInMemoryReyBeamDurableStores(): InMemoryReyBeamDurableStores {
  return Object.freeze({
    dedup: new InMemoryDedupIndex(),
    inbox: new InMemoryInboxStore(),
    outbox: new InMemoryOutboxStore(),
    pendingReceipts: new InMemoryPendingReceiptStore(),
    quarantine: new InMemoryQuarantineStore(),
  });
}

/** Compile-time port bundle used in tests to assert structural compatibility. */
export type ReyBeamDurablePorts = Readonly<{
  dedup: DedupIndex;
  inbox: InboxStore;
  outbox: OutboxStore;
  pendingReceipts: PendingReceiptStore;
  quarantine: QuarantineStore;
}>;

export function asReyBeamDurablePorts(stores: InMemoryReyBeamDurableStores): ReyBeamDurablePorts {
  return stores;
}