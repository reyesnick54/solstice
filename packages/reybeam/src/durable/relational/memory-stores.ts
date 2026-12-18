import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { assertDurableContentHash } from './integrity.ts';
import type { ReyBeamBundleId } from '../../ids.ts';
import type {
  BundleStore,
  DedupIndex,
  InboxStore,
  OutboxStore,
  PendingReceiptStore,
  QuarantineStore,
  ReyBeamDurableStores,
} from './ports.ts';
import type {
  ReyBeamBundleQueueRecord,
  ReyBeamBundleQueueState,
  ReyBeamDedupRecord,
  ReyBeamEgressId,
  ReyBeamRelationalInboxRecord,
  ReyBeamInboxStatus,
  ReyBeamLocalNodeId,
  ReyBeamOutboxDeliveryState,
  ReyBeamOutboxRecord,
  ReyBeamPendingReceiptRecord,
  ReyBeamQuarantineId,
  ReyBeamQuarantineRecord,
  ReyBeamIngressId,
} from './records.ts';

function dedupKey(localNodeId: string, originIdentity: string, objectId: string): string {
  return `${localNodeId}\u0000${originIdentity}\u0000${objectId}`;
}

function inboxKey(localNodeId: string, ingressId: string): string {
  return `${localNodeId}\u0000${ingressId}`;
}

function outboxKey(localNodeId: string, egressId: string): string {
  return `${localNodeId}\u0000${egressId}`;
}

function bundleKey(localNodeId: string, bundleId: string): string {
  return `${localNodeId}\u0000${bundleId}`;
}

function bundleObjectKey(localNodeId: string, originIdentity: string, objectId: string): string {
  return `${localNodeId}\u0000${originIdentity}\u0000${objectId}`;
}

function receiptKey(localNodeId: string, receiptId: string): string {
  return `${localNodeId}\u0000${receiptId}`;
}

function quarantineKey(localNodeId: string, quarantineId: string): string {
  return `${localNodeId}\u0000${quarantineId}`;
}

export class InMemoryReyBeamInboxStore implements InboxStore {
  private readonly rows = new Map<string, ReyBeamRelationalInboxRecord>();

  async get(localNodeId: ReyBeamLocalNodeId, ingressId: ReyBeamIngressId): Promise<ReyBeamRelationalInboxRecord | undefined> {
    return this.rows.get(inboxKey(localNodeId, ingressId));
  }

  async insert(record: ReyBeamRelationalInboxRecord): Promise<void> {
    if (this.rows.has(inboxKey(record.localNodeId, record.ingressId))) {
      throw new Error('reybeam inbox ingress id already exists');
    }
    assertDurableContentHash(record.envelopeCanonical, record.contentHash);
    this.rows.set(inboxKey(record.localNodeId, record.ingressId), Object.freeze({ ...record }));
  }

  async list(
    localNodeId: ReyBeamLocalNodeId,
    status?: ReyBeamInboxStatus,
  ): Promise<readonly ReyBeamRelationalInboxRecord[]> {
    return [...this.rows.values()].filter(
      (row) => row.localNodeId === localNodeId && (!status || row.status === status),
    );
  }

  async listAllForBackup(): Promise<readonly ReyBeamRelationalInboxRecord[]> {
    return Object.freeze([...this.rows.values()]);
  }

  replaceAllForBackup(rows: readonly ReyBeamRelationalInboxRecord[]): void {
    this.rows.clear();
    for (const row of rows) {
      this.rows.set(inboxKey(row.localNodeId, row.ingressId), Object.freeze({ ...row }));
    }
  }

  async markCompleted(
    localNodeId: ReyBeamLocalNodeId,
    ingressId: ReyBeamIngressId,
    completedAt: string,
  ): Promise<void> {
    const key = inboxKey(localNodeId, ingressId);
    const existing = this.rows.get(key);
    if (!existing) {
      return;
    }
    const completed: UtcInstant = asUtcInstant(completedAt);
    this.rows.set(
      key,
      Object.freeze({
        ...existing,
        status: 'COMPLETED',
        completedAt: completed,
      }),
    );
  }
}

export class InMemoryReyBeamBundleStore implements BundleStore {
  private readonly rows = new Map<string, ReyBeamBundleQueueRecord>();
  private readonly objectIndex = new Map<string, string>();

  async enqueue(record: ReyBeamBundleQueueRecord): Promise<'enqueued' | 'exists'> {
    assertDurableContentHash(record.envelopeCanonical, record.contentHash);
    const key = bundleKey(record.localNodeId, record.bundleId);
    if (this.rows.has(key)) {
      return 'exists';
    }
    const objKey = bundleObjectKey(record.localNodeId, record.originIdentity, record.objectId);
    const existingEgress = this.objectIndex.get(objKey);
    if (existingEgress !== undefined) {
      const existing = this.rows.get(bundleKey(record.localNodeId, existingEgress));
      if (existing && existing.queueState !== 'EXPIRED_DROPPED') {
        if (
          existing.envelopeDigest === record.envelopeDigest &&
          (existing.queueState === 'QUEUED' || existing.queueState === 'FORWARDED')
        ) {
          return 'exists';
        }
        throw new Error('reybeam bundle object key already bound to a different envelope digest');
      }
    }
    this.rows.set(key, Object.freeze({ ...record }));
    if (record.queueState === 'QUEUED') {
      this.objectIndex.set(objKey, record.bundleId);
    }
    return 'enqueued';
  }

  async get(
    localNodeId: ReyBeamLocalNodeId,
    bundleId: ReyBeamBundleId,
  ): Promise<ReyBeamBundleQueueRecord | undefined> {
    return this.rows.get(bundleKey(localNodeId, bundleId));
  }

  async getActiveByObjectKey(
    localNodeId: ReyBeamLocalNodeId,
    originIdentity: string,
    objectId: string,
  ): Promise<ReyBeamBundleQueueRecord | undefined> {
    const bundleId = this.objectIndex.get(bundleObjectKey(localNodeId, originIdentity, objectId));
    if (!bundleId) {
      return undefined;
    }
    const row = this.rows.get(bundleKey(localNodeId, bundleId));
    if (!row || row.queueState === 'EXPIRED_DROPPED') {
      return undefined;
    }
    return row;
  }

  async listQueued(localNodeId: ReyBeamLocalNodeId): Promise<readonly ReyBeamBundleQueueRecord[]> {
    return [...this.rows.values()]
      .filter((row) => row.localNodeId === localNodeId && row.queueState === 'QUEUED')
      .sort((left, right) => Date.parse(left.queuedAt) - Date.parse(right.queuedAt));
  }

  async markState(
    localNodeId: ReyBeamLocalNodeId,
    bundleId: ReyBeamBundleId,
    state: ReyBeamBundleQueueState,
    patch: Readonly<{ readonly forwardedAt?: UtcInstant | null }>,
  ): Promise<void> {
    const key = bundleKey(localNodeId, bundleId);
    const existing = this.rows.get(key);
    if (!existing) {
      return;
    }
    const next = Object.freeze({
      ...existing,
      queueState: state,
      forwardedAt: patch.forwardedAt !== undefined ? patch.forwardedAt : existing.forwardedAt,
    });
    this.rows.set(key, next);
    const objKey = bundleObjectKey(localNodeId, existing.originIdentity, existing.objectId);
    if (state === 'EXPIRED_DROPPED') {
      this.objectIndex.delete(objKey);
    } else if (state === 'FORWARDED') {
      this.objectIndex.delete(objKey);
    }
  }

  async listAllForBackup(): Promise<readonly ReyBeamBundleQueueRecord[]> {
    return Object.freeze([...this.rows.values()]);
  }

  replaceAllForBackup(rows: readonly ReyBeamBundleQueueRecord[]): void {
    this.rows.clear();
    this.objectIndex.clear();
    for (const row of rows) {
      this.rows.set(bundleKey(row.localNodeId, row.bundleId), Object.freeze({ ...row }));
      if (row.queueState === 'QUEUED') {
        this.objectIndex.set(
          bundleObjectKey(row.localNodeId, row.originIdentity, row.objectId),
          row.bundleId,
        );
      }
    }
  }
}

export class InMemoryReyBeamOutboxStore implements OutboxStore {
  private readonly rows = new Map<string, ReyBeamOutboxRecord>();
  private readonly beamIds = new Map<string, string>();

  async enqueue(record: ReyBeamOutboxRecord): Promise<void> {
    assertDurableContentHash(record.frameCanonical, record.contentHash);
    const key = outboxKey(record.localNodeId, record.egressId);
    const beamKey = `${record.localNodeId}\u0000${record.beamIdHex}`;
    if (this.rows.has(key)) {
      return;
    }
    if (this.beamIds.has(beamKey)) {
      throw new Error('reybeam outbox beam id already enqueued for node');
    }
    this.rows.set(key, Object.freeze({ ...record }));
    this.beamIds.set(beamKey, record.egressId);
  }

  async get(
    localNodeId: ReyBeamLocalNodeId,
    egressId: ReyBeamEgressId,
  ): Promise<ReyBeamOutboxRecord | undefined> {
    return this.rows.get(outboxKey(localNodeId, egressId));
  }

  async claimBatch(input: {
    readonly localNodeId: ReyBeamLocalNodeId;
    readonly now: string;
    readonly workerId: string;
    readonly limit: number;
    readonly leaseMs: number;
  }): Promise<readonly ReyBeamOutboxRecord[]> {
    const due = [...this.rows.values()]
      .filter(
        (row) =>
          row.localNodeId === input.localNodeId &&
          (row.deliveryState === 'PENDING' ||
            (row.deliveryState === 'CLAIMED' &&
              row.lockedAt !== null &&
              Date.parse(row.lockedAt) + input.leaseMs <= Date.parse(input.now))),
      )
      .sort((left, right) => Date.parse(left.nextAttemptAt) - Date.parse(right.nextAttemptAt))
      .slice(0, input.limit);
    const claimed: ReyBeamOutboxRecord[] = [];
    const now = asUtcInstant(input.now);
    for (const row of due) {
      const next = Object.freeze({
        ...row,
        deliveryState: 'CLAIMED' as const,
        lockedBy: input.workerId,
        lockedAt: now,
        attemptCount: row.attemptCount + 1,
        lastAttemptAt: now,
      });
      this.rows.set(outboxKey(row.localNodeId, row.egressId), next);
      claimed.push(next);
    }
    return claimed;
  }

  async markDelivered(
    localNodeId: ReyBeamLocalNodeId,
    egressId: ReyBeamEgressId,
    now: string,
  ): Promise<void> {
    const key = outboxKey(localNodeId, egressId);
    const existing = this.rows.get(key);
    if (!existing) {
      return;
    }
    this.rows.set(
      key,
      Object.freeze({
        ...existing,
        deliveryState: 'DELIVERED',
        deliveredAt: asUtcInstant(now),
        lockedBy: null,
        lockedAt: null,
      }),
    );
  }

  async list(
    localNodeId: ReyBeamLocalNodeId,
    state?: ReyBeamOutboxDeliveryState,
  ): Promise<readonly ReyBeamOutboxRecord[]> {
    return [...this.rows.values()].filter(
      (row) => row.localNodeId === localNodeId && (!state || row.deliveryState === state),
    );
  }

  async listAllForBackup(): Promise<readonly ReyBeamOutboxRecord[]> {
    return Object.freeze([...this.rows.values()]);
  }

  replaceAllForBackup(rows: readonly ReyBeamOutboxRecord[]): void {
    this.rows.clear();
    this.beamIds.clear();
    for (const row of rows) {
      this.rows.set(outboxKey(row.localNodeId, row.egressId), Object.freeze({ ...row }));
      this.beamIds.set(`${row.localNodeId}\u0000${row.beamIdHex}`, row.egressId);
    }
  }
}

export class InMemoryReyBeamDedupIndex implements DedupIndex {
  private readonly rows = new Map<string, ReyBeamDedupRecord>();

  async getByObjectKey(
    localNodeId: ReyBeamLocalNodeId,
    originIdentity: string,
    objectId: string,
  ): Promise<ReyBeamDedupRecord | undefined> {
    return this.rows.get(dedupKey(localNodeId, originIdentity, objectId));
  }

  async insert(record: ReyBeamDedupRecord): Promise<void> {
    const key = dedupKey(record.localNodeId, record.originIdentity, record.objectId);
    if (this.rows.has(key)) {
      throw new Error('reybeam dedup object key already reserved');
    }
    this.rows.set(key, Object.freeze({ ...record }));
  }

  async listAllForBackup(): Promise<readonly ReyBeamDedupRecord[]> {
    return Object.freeze([...this.rows.values()]);
  }

  replaceAllForBackup(rows: readonly ReyBeamDedupRecord[]): void {
    this.rows.clear();
    for (const row of rows) {
      this.rows.set(dedupKey(row.localNodeId, row.originIdentity, row.objectId), Object.freeze({ ...row }));
    }
  }
}

export class InMemoryReyBeamPendingReceiptStore implements PendingReceiptStore {
  private readonly rows = new Map<string, ReyBeamPendingReceiptRecord>();

  async get(
    localNodeId: ReyBeamLocalNodeId,
    receiptId: string,
  ): Promise<ReyBeamPendingReceiptRecord | undefined> {
    return this.rows.get(receiptKey(localNodeId, receiptId));
  }

  async stage(record: ReyBeamPendingReceiptRecord): Promise<'staged' | 'duplicate'> {
    const key = receiptKey(record.localNodeId, record.receiptId);
    if (this.rows.has(key)) {
      return 'duplicate';
    }
    assertDurableContentHash(record.receiptCanonical, record.contentHash);
    this.rows.set(key, Object.freeze({ ...record }));
    return 'staged';
  }

  async listPending(localNodeId: ReyBeamLocalNodeId): Promise<readonly ReyBeamPendingReceiptRecord[]> {
    return [...this.rows.values()].filter((row) => row.localNodeId === localNodeId);
  }

  async remove(localNodeId: ReyBeamLocalNodeId, receiptId: string): Promise<void> {
    this.rows.delete(receiptKey(localNodeId, receiptId));
  }

  async listAllForBackup(): Promise<readonly ReyBeamPendingReceiptRecord[]> {
    return Object.freeze([...this.rows.values()]);
  }

  replaceAllForBackup(rows: readonly ReyBeamPendingReceiptRecord[]): void {
    this.rows.clear();
    for (const row of rows) {
      this.rows.set(receiptKey(row.localNodeId, row.receiptId), Object.freeze({ ...row }));
    }
  }
}

export class InMemoryReyBeamQuarantineStore implements QuarantineStore {
  private readonly rows = new Map<string, ReyBeamQuarantineRecord>();

  async record(entry: ReyBeamQuarantineRecord): Promise<void> {
    this.rows.set(quarantineKey(entry.localNodeId, entry.quarantineId), Object.freeze({ ...entry }));
  }

  async get(
    localNodeId: ReyBeamLocalNodeId,
    quarantineId: ReyBeamQuarantineId,
  ): Promise<ReyBeamQuarantineRecord | undefined> {
    return this.rows.get(quarantineKey(localNodeId, quarantineId));
  }

  async list(localNodeId: ReyBeamLocalNodeId): Promise<readonly ReyBeamQuarantineRecord[]> {
    return [...this.rows.values()].filter((row) => row.localNodeId === localNodeId);
  }

  async listAllForBackup(): Promise<readonly ReyBeamQuarantineRecord[]> {
    return Object.freeze([...this.rows.values()]);
  }

  replaceAllForBackup(rows: readonly ReyBeamQuarantineRecord[]): void {
    this.rows.clear();
    for (const row of rows) {
      this.rows.set(quarantineKey(row.localNodeId, row.quarantineId), Object.freeze({ ...row }));
    }
  }
}

export function createInMemoryReyBeamDurableStores(): ReyBeamDurableStores {
  return {
    inbox: new InMemoryReyBeamInboxStore(),
    outbox: new InMemoryReyBeamOutboxStore(),
    bundleStore: new InMemoryReyBeamBundleStore(),
    dedup: new InMemoryReyBeamDedupIndex(),
    pendingReceipts: new InMemoryReyBeamPendingReceiptStore(),
    quarantine: new InMemoryReyBeamQuarantineStore(),
  };
}

/** Point-in-time export for simulation DR drills (in-memory adapters only). */
export type ReyBeamRelationalMemorySnapshot = Readonly<{
  readonly inbox: readonly ReyBeamRelationalInboxRecord[];
  readonly outbox: readonly ReyBeamOutboxRecord[];
  readonly bundle: readonly ReyBeamBundleQueueRecord[];
  readonly dedup: readonly ReyBeamDedupRecord[];
  readonly pendingReceipts: readonly ReyBeamPendingReceiptRecord[];
  readonly quarantine: readonly ReyBeamQuarantineRecord[];
}>;

export const EMPTY_REYBEAM_RELATIONAL_MEMORY_SNAPSHOT: ReyBeamRelationalMemorySnapshot = Object.freeze({
  inbox: Object.freeze([]),
  outbox: Object.freeze([]),
  bundle: Object.freeze([]),
  dedup: Object.freeze([]),
  pendingReceipts: Object.freeze([]),
  quarantine: Object.freeze([]),
});

function assertInMemoryStores(stores: ReyBeamDurableStores): {
  inbox: InMemoryReyBeamInboxStore;
  outbox: InMemoryReyBeamOutboxStore;
  bundleStore: InMemoryReyBeamBundleStore;
  dedup: InMemoryReyBeamDedupIndex;
  pendingReceipts: InMemoryReyBeamPendingReceiptStore;
  quarantine: InMemoryReyBeamQuarantineStore;
} {
  if (
    stores.inbox instanceof InMemoryReyBeamInboxStore &&
    stores.outbox instanceof InMemoryReyBeamOutboxStore &&
    stores.bundleStore instanceof InMemoryReyBeamBundleStore &&
    stores.dedup instanceof InMemoryReyBeamDedupIndex &&
    stores.pendingReceipts instanceof InMemoryReyBeamPendingReceiptStore &&
    stores.quarantine instanceof InMemoryReyBeamQuarantineStore
  ) {
    return {
      inbox: stores.inbox,
      outbox: stores.outbox,
      bundleStore: stores.bundleStore,
      dedup: stores.dedup,
      pendingReceipts: stores.pendingReceipts,
      quarantine: stores.quarantine,
    };
  }
  throw new Error('ReyBeam relational snapshot requires in-memory durable stores');
}

export async function exportReyBeamRelationalMemorySnapshot(
  stores: ReyBeamDurableStores,
): Promise<ReyBeamRelationalMemorySnapshot> {
  const mem = assertInMemoryStores(stores);
  return Object.freeze({
    inbox: await mem.inbox.listAllForBackup(),
    outbox: await mem.outbox.listAllForBackup(),
    bundle: await mem.bundleStore.listAllForBackup(),
    dedup: await mem.dedup.listAllForBackup(),
    pendingReceipts: await mem.pendingReceipts.listAllForBackup(),
    quarantine: await mem.quarantine.listAllForBackup(),
  });
}

export type ReyBeamRelationalMemorySnapshotTable = keyof ReyBeamRelationalMemorySnapshot;

export type ReyBeamRelationalImportHooks = Readonly<{
  /** Simulation-only: invoked after each table restore step (for fault-injection tests). */
  readonly afterTable?: (table: ReyBeamRelationalMemorySnapshotTable) => void;
}>;

export async function importReyBeamRelationalMemorySnapshot(
  stores: ReyBeamDurableStores,
  snapshot: ReyBeamRelationalMemorySnapshot,
  hooks?: ReyBeamRelationalImportHooks,
): Promise<void> {
  const mem = assertInMemoryStores(stores);
  const backup = await exportReyBeamRelationalMemorySnapshot(stores);
  try {
    mem.inbox.replaceAllForBackup(snapshot.inbox);
    hooks?.afterTable?.('inbox');
    mem.outbox.replaceAllForBackup(snapshot.outbox);
    hooks?.afterTable?.('outbox');
    mem.bundleStore.replaceAllForBackup(snapshot.bundle);
    hooks?.afterTable?.('bundle');
    mem.dedup.replaceAllForBackup(snapshot.dedup);
    hooks?.afterTable?.('dedup');
    mem.pendingReceipts.replaceAllForBackup(snapshot.pendingReceipts);
    hooks?.afterTable?.('pendingReceipts');
    mem.quarantine.replaceAllForBackup(snapshot.quarantine);
    hooks?.afterTable?.('quarantine');
  } catch (error) {
    await importReyBeamRelationalMemorySnapshot(stores, backup);
    throw error;
  }
}