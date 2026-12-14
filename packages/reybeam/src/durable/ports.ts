import type { ReyBeamEnvelopeDigest, ReyBeamObjectKey } from '../ids.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';

import type {
  ReyBeamDedupRecord,
  ReyBeamInboxEntry,
  ReyBeamOutboxEntry,
  ReyBeamQuarantineEntry,
} from './types.ts';

/**
 * Idempotency index keyed by object_key + envelope_digest. Prevents duplicate
 * durable admission of the same authenticated envelope identity.
 */
export type DedupIndex = {
  tryRecord(record: ReyBeamDedupRecord): Promise<'recorded' | 'duplicate'>;
  has(object_key: ReyBeamObjectKey, envelope_digest: ReyBeamEnvelopeDigest): Promise<boolean>;
  get(
    object_key: ReyBeamObjectKey,
    envelope_digest: ReyBeamEnvelopeDigest,
  ): Promise<ReyBeamDedupRecord | undefined>;
};

/** Inbound ReyBeam objects awaiting downstream processing after crash recovery. */
export type InboxStore = {
  put(entry: ReyBeamInboxEntry): Promise<void>;
  get(
    object_key: ReyBeamObjectKey,
    envelope_digest: ReyBeamEnvelopeDigest,
  ): Promise<ReyBeamInboxEntry | undefined>;
  list(): Promise<readonly ReyBeamInboxEntry[]>;
};

/** Outbound ReyBeam objects and optional transport-attempt state for replay. */
export type OutboxStore = {
  put(entry: ReyBeamOutboxEntry): Promise<void>;
  get(
    object_key: ReyBeamObjectKey,
    envelope_digest: ReyBeamEnvelopeDigest,
  ): Promise<ReyBeamOutboxEntry | undefined>;
  list(): Promise<readonly ReyBeamOutboxEntry[]>;
  remove(
    object_key: ReyBeamObjectKey,
    envelope_digest: ReyBeamEnvelopeDigest,
  ): Promise<boolean>;
};

/**
 * Scoped receipts received but not yet merged into a receipt aggregate.
 * Keys use receipt_id; object_key is indexed for per-object replay.
 */
export type PendingReceiptStore = {
  put(receipt: ScopedReceipt): Promise<void>;
  get(receipt_id: string): Promise<ScopedReceipt | undefined>;
  listByObjectKey(object_key: string): Promise<readonly ScopedReceipt[]>;
  remove(receipt_id: string): Promise<boolean>;
};

/** Failed or rejected durable rows isolated from inbox/outbox happy paths. */
export type QuarantineStore = {
  record(entry: ReyBeamQuarantineEntry): Promise<void>;
  get(quarantine_id: string): Promise<ReyBeamQuarantineEntry | undefined>;
  list(): Promise<readonly ReyBeamQuarantineEntry[]>;
};