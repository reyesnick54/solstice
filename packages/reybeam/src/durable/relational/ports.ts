import type {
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

export type InboxStore = {
  get(localNodeId: ReyBeamLocalNodeId, ingressId: ReyBeamIngressId): Promise<ReyBeamRelationalInboxRecord | undefined>;
  insert(record: ReyBeamRelationalInboxRecord): Promise<void>;
  list(
    localNodeId: ReyBeamLocalNodeId,
    status?: ReyBeamInboxStatus,
  ): Promise<readonly ReyBeamRelationalInboxRecord[]>;
  markCompleted(
    localNodeId: ReyBeamLocalNodeId,
    ingressId: ReyBeamIngressId,
    completedAt: string,
  ): Promise<void>;
};

export type OutboxStore = {
  enqueue(record: ReyBeamOutboxRecord): Promise<void>;
  get(localNodeId: ReyBeamLocalNodeId, egressId: ReyBeamEgressId): Promise<ReyBeamOutboxRecord | undefined>;
  claimBatch(input: {
    readonly localNodeId: ReyBeamLocalNodeId;
    readonly now: string;
    readonly workerId: string;
    readonly limit: number;
    readonly leaseMs: number;
  }): Promise<readonly ReyBeamOutboxRecord[]>;
  markDelivered(localNodeId: ReyBeamLocalNodeId, egressId: ReyBeamEgressId, now: string): Promise<void>;
  list(
    localNodeId: ReyBeamLocalNodeId,
    state?: ReyBeamOutboxDeliveryState,
  ): Promise<readonly ReyBeamOutboxRecord[]>;
};

export type DedupIndex = {
  getByObjectKey(
    localNodeId: ReyBeamLocalNodeId,
    originIdentity: string,
    objectId: string,
  ): Promise<ReyBeamDedupRecord | undefined>;
  insert(record: ReyBeamDedupRecord): Promise<void>;
};

export type PendingReceiptStore = {
  get(
    localNodeId: ReyBeamLocalNodeId,
    receiptId: string,
  ): Promise<ReyBeamPendingReceiptRecord | undefined>;
  stage(record: ReyBeamPendingReceiptRecord): Promise<'staged' | 'duplicate'>;
  listPending(localNodeId: ReyBeamLocalNodeId): Promise<readonly ReyBeamPendingReceiptRecord[]>;
  remove(localNodeId: ReyBeamLocalNodeId, receiptId: string): Promise<void>;
};

export type QuarantineStore = {
  record(entry: ReyBeamQuarantineRecord): Promise<void>;
  get(
    localNodeId: ReyBeamLocalNodeId,
    quarantineId: ReyBeamQuarantineId,
  ): Promise<ReyBeamQuarantineRecord | undefined>;
  list(localNodeId: ReyBeamLocalNodeId): Promise<readonly ReyBeamQuarantineRecord[]>;
};

export type ReyBeamDurableStores = {
  readonly inbox: InboxStore;
  readonly outbox: OutboxStore;
  readonly dedup: DedupIndex;
  readonly pendingReceipts: PendingReceiptStore;
  readonly quarantine: QuarantineStore;
};