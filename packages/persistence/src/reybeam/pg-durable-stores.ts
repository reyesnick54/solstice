import type { Pool, PoolClient, QueryResultRow } from 'pg';

import type { ReyBeamBundleId } from '@solstice/reybeam';
import {
  acceptIngressAtomic,
  assertDurableContentHash,
  selectIngressAcceptStores,
  type BundleStore,
  type DedupIndex,
  type InboxStore,
  type OutboxStore,
  type PendingReceiptStore,
  type QuarantineStore,
  type ReyBeamBundleQueueRecord,
  type ReyBeamBundleQueueState,
  type ReyBeamDedupRecord,
  type ReyBeamDurableStores,
  type ReyBeamEgressId,
  type ReyBeamRelationalInboxRecord,
  type ReyBeamInboxStatus,
  type ReyBeamIngressAcceptInput,
  type ReyBeamIngressAcceptOutcome,
  type ReyBeamIngressId,
  type ReyBeamLocalNodeId,
  type ReyBeamOutboxDeliveryState,
  type ReyBeamOutboxRecord,
  type ReyBeamPendingReceiptRecord,
  type ReyBeamQuarantineId,
  type ReyBeamQuarantineReasonCode,
  type ReyBeamQuarantineRecord,
} from '@solstice/reybeam/durable/relational';
import type { UtcInstant } from '@solstice/domain';
import { withTransaction } from '../postgres/write.ts';

type Db = Pool | PoolClient;

function toInstant(value: Date | string): UtcInstant {
  return (value instanceof Date ? value.toISOString() : value) as UtcInstant;
}

function mapInbox(row: QueryResultRow): ReyBeamRelationalInboxRecord {
  assertDurableContentHash(row.envelope_canonical, row.content_hash);
  return Object.freeze({
    localNodeId: row.local_node_id as ReyBeamLocalNodeId,
    ingressId: row.ingress_id as ReyBeamIngressId,
    originIdentity: row.origin_identity,
    objectId: row.object_id,
    envelopeDigest: row.envelope_digest,
    envelopeCanonical: row.envelope_canonical,
    contentHash: row.content_hash,
    status: row.status as ReyBeamInboxStatus,
    firstSeenAt: toInstant(row.first_seen_at),
    completedAt: row.completed_at ? toInstant(row.completed_at) : null,
    attemptCount: row.attempt_count,
    lastErrorCode: row.last_error_code,
    lastErrorSafe: row.last_error_safe,
  });
}

function mapOutbox(row: QueryResultRow): ReyBeamOutboxRecord {
  assertDurableContentHash(row.frame_canonical, row.content_hash);
  return Object.freeze({
    localNodeId: row.local_node_id as ReyBeamLocalNodeId,
    egressId: row.egress_id as ReyBeamEgressId,
    beamIdHex: row.beam_id_hex,
    frameCanonical: row.frame_canonical,
    contentHash: row.content_hash,
    deliveryState: row.delivery_state as ReyBeamOutboxDeliveryState,
    attemptCount: row.attempt_count,
    nextAttemptAt: toInstant(row.next_attempt_at),
    lastAttemptAt: row.last_attempt_at ? toInstant(row.last_attempt_at) : null,
    lockedBy: row.locked_by,
    lockedAt: row.locked_at ? toInstant(row.locked_at) : null,
    deliveredAt: row.delivered_at ? toInstant(row.delivered_at) : null,
    createdAt: toInstant(row.created_at),
  });
}

function mapDedup(row: QueryResultRow): ReyBeamDedupRecord {
  return Object.freeze({
    localNodeId: row.local_node_id as ReyBeamLocalNodeId,
    originIdentity: row.origin_identity,
    objectId: row.object_id,
    envelopeDigest: row.envelope_digest,
    firstAcceptedIngressId: row.first_accepted_ingress_id as ReyBeamIngressId,
    acceptedAt: toInstant(row.accepted_at),
  });
}

function mapPendingReceipt(row: QueryResultRow): ReyBeamPendingReceiptRecord {
  assertDurableContentHash(row.receipt_canonical, row.content_hash);
  return Object.freeze({
    localNodeId: row.local_node_id as ReyBeamLocalNodeId,
    receiptId: row.receipt_id,
    objectKey: row.object_key,
    envelopeDigest: row.envelope_digest,
    receiptCanonical: row.receipt_canonical,
    contentHash: row.content_hash,
    issuerIdentity: row.issuer_identity,
    authorizedScope: row.authorized_scope,
    observationTime: toInstant(row.observation_time),
    pendingSince: toInstant(row.pending_since),
  });
}

function mapBundleQueue(row: QueryResultRow): ReyBeamBundleQueueRecord {
  assertDurableContentHash(row.envelope_canonical, row.content_hash);
  return Object.freeze({
    localNodeId: row.local_node_id as ReyBeamLocalNodeId,
    bundleId: row.bundle_id as ReyBeamBundleId,
    originIdentity: row.origin_identity,
    objectId: row.object_id,
    envelopeDigest: row.envelope_digest,
    envelopeCanonical: row.envelope_canonical,
    contentHash: row.content_hash,
    applicationDeadline: toInstant(row.application_deadline),
    transportLifetimeDeadline: toInstant(row.transport_lifetime_deadline),
    queueState: row.queue_state as ReyBeamBundleQueueState,
    queuedAt: toInstant(row.queued_at),
    forwardedAt: row.forwarded_at ? toInstant(row.forwarded_at) : null,
  });
}

function mapQuarantine(row: QueryResultRow): ReyBeamQuarantineRecord {
  return Object.freeze({
    localNodeId: row.local_node_id as ReyBeamLocalNodeId,
    quarantineId: row.quarantine_id as ReyBeamQuarantineId,
    reasonCode: row.reason_code as ReyBeamQuarantineReasonCode,
    reasonSafe: row.reason_safe,
    originIdentity: row.origin_identity,
    objectId: row.object_id,
    envelopeDigest: row.envelope_digest,
    ingressId: row.ingress_id,
    payloadHash: row.payload_hash,
    quarantinedAt: toInstant(row.quarantined_at),
    retryable: row.retryable,
  });
}

export class PostgresReyBeamInboxStore implements InboxStore {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async get(localNodeId: ReyBeamLocalNodeId, ingressId: ReyBeamIngressId): Promise<ReyBeamRelationalInboxRecord | undefined> {
    const result = await this.db.query(
      `SELECT * FROM reybeam.inbox WHERE local_node_id = $1 AND ingress_id = $2`,
      [localNodeId, ingressId],
    );
    return result.rows[0] ? mapInbox(result.rows[0]) : undefined;
  }

  async insert(record: ReyBeamRelationalInboxRecord): Promise<void> {
    assertDurableContentHash(record.envelopeCanonical, record.contentHash);
    await this.db.query(
      `INSERT INTO reybeam.inbox (
         local_node_id, ingress_id, origin_identity, object_id, envelope_digest,
         envelope_canonical, content_hash, status, first_seen_at, completed_at,
         attempt_count, last_error_code, last_error_safe
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, $10, $11, $12, $13)`,
      [
        record.localNodeId,
        record.ingressId,
        record.originIdentity,
        record.objectId,
        record.envelopeDigest,
        record.envelopeCanonical,
        record.contentHash,
        record.status,
        record.firstSeenAt,
        record.completedAt,
        record.attemptCount,
        record.lastErrorCode,
        record.lastErrorSafe,
      ],
    );
  }

  async list(
    localNodeId: ReyBeamLocalNodeId,
    status?: ReyBeamInboxStatus,
  ): Promise<readonly ReyBeamRelationalInboxRecord[]> {
    const result = status
      ? await this.db.query(
          `SELECT * FROM reybeam.inbox WHERE local_node_id = $1 AND status = $2 ORDER BY first_seen_at`,
          [localNodeId, status],
        )
      : await this.db.query(`SELECT * FROM reybeam.inbox WHERE local_node_id = $1 ORDER BY first_seen_at`, [
          localNodeId,
        ]);
    return result.rows.map(mapInbox);
  }

  async markCompleted(
    localNodeId: ReyBeamLocalNodeId,
    ingressId: ReyBeamIngressId,
    completedAt: string,
  ): Promise<void> {
    await this.db.query(
      `UPDATE reybeam.inbox
          SET status = 'COMPLETED', completed_at = $3::timestamptz
        WHERE local_node_id = $1 AND ingress_id = $2`,
      [localNodeId, ingressId, completedAt],
    );
  }
}

export class PostgresReyBeamOutboxStore implements OutboxStore {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async enqueue(record: ReyBeamOutboxRecord): Promise<void> {
    assertDurableContentHash(record.frameCanonical, record.contentHash);
    await this.db.query(
      `INSERT INTO reybeam.outbox (
         local_node_id, egress_id, beam_id_hex, frame_canonical, content_hash,
         delivery_state, attempt_count, next_attempt_at, last_attempt_at,
         locked_by, locked_at, delivered_at, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9, $10, $11, $12, $13::timestamptz)
       ON CONFLICT (local_node_id, egress_id) DO NOTHING`,
      [
        record.localNodeId,
        record.egressId,
        record.beamIdHex,
        record.frameCanonical,
        record.contentHash,
        record.deliveryState,
        record.attemptCount,
        record.nextAttemptAt,
        record.lastAttemptAt,
        record.lockedBy,
        record.lockedAt,
        record.deliveredAt,
        record.createdAt,
      ],
    );
  }

  async get(
    localNodeId: ReyBeamLocalNodeId,
    egressId: ReyBeamEgressId,
  ): Promise<ReyBeamOutboxRecord | undefined> {
    const result = await this.db.query(
      `SELECT * FROM reybeam.outbox WHERE local_node_id = $1 AND egress_id = $2`,
      [localNodeId, egressId],
    );
    return result.rows[0] ? mapOutbox(result.rows[0]) : undefined;
  }

  async claimBatch(input: {
    readonly localNodeId: ReyBeamLocalNodeId;
    readonly now: string;
    readonly workerId: string;
    readonly limit: number;
    readonly leaseMs: number;
  }): Promise<readonly ReyBeamOutboxRecord[]> {
    const result = await this.db.query({
      text: `WITH claimed AS (
               SELECT egress_id
                 FROM reybeam.outbox
                WHERE local_node_id = $5
                  AND (
                        (
                          delivery_state = 'PENDING'
                          AND next_attempt_at <= $1::timestamptz
                        )
                        OR (
                          delivery_state = 'CLAIMED'
                          AND locked_at IS NOT NULL
                          AND locked_at <= $1::timestamptz - ($2::text || ' milliseconds')::interval
                        )
                      )
                ORDER BY next_attempt_at
                LIMIT $3
                FOR UPDATE SKIP LOCKED
             )
             UPDATE reybeam.outbox o
                SET delivery_state = 'CLAIMED',
                    locked_by = $4,
                    locked_at = $1::timestamptz,
                    attempt_count = o.attempt_count + 1,
                    last_attempt_at = $1::timestamptz
               FROM claimed
              WHERE o.local_node_id = $5
                AND o.egress_id = claimed.egress_id
              RETURNING o.*`,
      values: [input.now, String(input.leaseMs), input.limit, input.workerId, input.localNodeId],
    });
    return result.rows.map(mapOutbox);
  }

  async markDelivered(
    localNodeId: ReyBeamLocalNodeId,
    egressId: ReyBeamEgressId,
    now: string,
  ): Promise<void> {
    await this.db.query(
      `UPDATE reybeam.outbox
          SET delivery_state = 'DELIVERED',
              delivered_at = $3::timestamptz,
              locked_by = NULL,
              locked_at = NULL
        WHERE local_node_id = $1 AND egress_id = $2`,
      [localNodeId, egressId, now],
    );
  }

  async list(
    localNodeId: ReyBeamLocalNodeId,
    state?: ReyBeamOutboxDeliveryState,
  ): Promise<readonly ReyBeamOutboxRecord[]> {
    const result = state
      ? await this.db.query(
          `SELECT * FROM reybeam.outbox WHERE local_node_id = $1 AND delivery_state = $2 ORDER BY created_at`,
          [localNodeId, state],
        )
      : await this.db.query(`SELECT * FROM reybeam.outbox WHERE local_node_id = $1 ORDER BY created_at`, [localNodeId]);
    return result.rows.map(mapOutbox);
  }
}

export class PostgresReyBeamDedupIndex implements DedupIndex {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async getByObjectKey(
    localNodeId: ReyBeamLocalNodeId,
    originIdentity: string,
    objectId: string,
  ): Promise<ReyBeamDedupRecord | undefined> {
    const result = await this.db.query(
      `SELECT * FROM reybeam.dedup_index
        WHERE local_node_id = $1 AND origin_identity = $2 AND object_id = $3`,
      [localNodeId, originIdentity, objectId],
    );
    return result.rows[0] ? mapDedup(result.rows[0]) : undefined;
  }

  async insert(record: ReyBeamDedupRecord): Promise<void> {
    await this.db.query(
      `INSERT INTO reybeam.dedup_index (
         local_node_id, origin_identity, object_id, envelope_digest,
         first_accepted_ingress_id, accepted_at
       ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz)`,
      [
        record.localNodeId,
        record.originIdentity,
        record.objectId,
        record.envelopeDigest,
        record.firstAcceptedIngressId,
        record.acceptedAt,
      ],
    );
  }
}

export class PostgresReyBeamPendingReceiptStore implements PendingReceiptStore {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async get(
    localNodeId: ReyBeamLocalNodeId,
    receiptId: string,
  ): Promise<ReyBeamPendingReceiptRecord | undefined> {
    const result = await this.db.query(
      `SELECT * FROM reybeam.pending_receipt WHERE local_node_id = $1 AND receipt_id = $2`,
      [localNodeId, receiptId],
    );
    return result.rows[0] ? mapPendingReceipt(result.rows[0]) : undefined;
  }

  async stage(record: ReyBeamPendingReceiptRecord): Promise<'staged' | 'duplicate'> {
    assertDurableContentHash(record.receiptCanonical, record.contentHash);
    const result = await this.db.query(
      `INSERT INTO reybeam.pending_receipt (
         local_node_id, receipt_id, object_key, envelope_digest, receipt_canonical,
         content_hash, issuer_identity, authorized_scope, observation_time, pending_since
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, $10::timestamptz)
       ON CONFLICT (local_node_id, receipt_id) DO NOTHING
       RETURNING receipt_id`,
      [
        record.localNodeId,
        record.receiptId,
        record.objectKey,
        record.envelopeDigest,
        record.receiptCanonical,
        record.contentHash,
        record.issuerIdentity,
        record.authorizedScope,
        record.observationTime,
        record.pendingSince,
      ],
    );
    return result.rowCount && result.rowCount > 0 ? 'staged' : 'duplicate';
  }

  async listPending(localNodeId: ReyBeamLocalNodeId): Promise<readonly ReyBeamPendingReceiptRecord[]> {
    const result = await this.db.query(
      `SELECT * FROM reybeam.pending_receipt WHERE local_node_id = $1 ORDER BY pending_since`,
      [localNodeId],
    );
    return result.rows.map(mapPendingReceipt);
  }

  async remove(localNodeId: ReyBeamLocalNodeId, receiptId: string): Promise<void> {
    await this.db.query(`DELETE FROM reybeam.pending_receipt WHERE local_node_id = $1 AND receipt_id = $2`, [
      localNodeId,
      receiptId,
    ]);
  }
}

export class PostgresReyBeamQuarantineStore implements QuarantineStore {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async record(entry: ReyBeamQuarantineRecord): Promise<void> {
    await this.db.query(
      `INSERT INTO reybeam.quarantine (
         local_node_id, quarantine_id, reason_code, reason_safe, origin_identity,
         object_id, envelope_digest, ingress_id, payload_hash, quarantined_at, retryable
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz, $11)
       ON CONFLICT (local_node_id, quarantine_id) DO NOTHING`,
      [
        entry.localNodeId,
        entry.quarantineId,
        entry.reasonCode,
        entry.reasonSafe,
        entry.originIdentity,
        entry.objectId,
        entry.envelopeDigest,
        entry.ingressId,
        entry.payloadHash,
        entry.quarantinedAt,
        entry.retryable,
      ],
    );
  }

  async get(
    localNodeId: ReyBeamLocalNodeId,
    quarantineId: ReyBeamQuarantineId,
  ): Promise<ReyBeamQuarantineRecord | undefined> {
    const result = await this.db.query(
      `SELECT * FROM reybeam.quarantine WHERE local_node_id = $1 AND quarantine_id = $2`,
      [localNodeId, quarantineId],
    );
    return result.rows[0] ? mapQuarantine(result.rows[0]) : undefined;
  }

  async list(localNodeId: ReyBeamLocalNodeId): Promise<readonly ReyBeamQuarantineRecord[]> {
    const result = await this.db.query(
      `SELECT * FROM reybeam.quarantine WHERE local_node_id = $1 ORDER BY quarantined_at`,
      [localNodeId],
    );
    return result.rows.map(mapQuarantine);
  }
}

export class PostgresReyBeamBundleStore implements BundleStore {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async enqueue(record: ReyBeamBundleQueueRecord): Promise<'enqueued' | 'exists'> {
    assertDurableContentHash(record.envelopeCanonical, record.contentHash);
    try {
      await this.db.query(
        `INSERT INTO reybeam.bundle_queue (
           local_node_id, bundle_id, origin_identity, object_id, envelope_digest,
           envelope_canonical, content_hash, application_deadline, transport_lifetime_deadline,
           queue_state, queued_at, forwarded_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9::timestamptz, $10, $11::timestamptz, $12)`,
        [
          record.localNodeId,
          record.bundleId,
          record.originIdentity,
          record.objectId,
          record.envelopeDigest,
          record.envelopeCanonical,
          record.contentHash,
          record.applicationDeadline,
          record.transportLifetimeDeadline,
          record.queueState,
          record.queuedAt,
          record.forwardedAt,
        ],
      );
      return 'enqueued';
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === '23505') {
        return 'exists';
      }
      throw error;
    }
  }

  async get(
    localNodeId: ReyBeamLocalNodeId,
    bundleId: ReyBeamBundleId,
  ): Promise<ReyBeamBundleQueueRecord | undefined> {
    const result = await this.db.query(
      `SELECT * FROM reybeam.bundle_queue WHERE local_node_id = $1 AND bundle_id = $2`,
      [localNodeId, bundleId],
    );
    return result.rows[0] ? mapBundleQueue(result.rows[0]) : undefined;
  }

  async getActiveByObjectKey(
    localNodeId: ReyBeamLocalNodeId,
    originIdentity: string,
    objectId: string,
  ): Promise<ReyBeamBundleQueueRecord | undefined> {
    const result = await this.db.query(
      `SELECT * FROM reybeam.bundle_queue
        WHERE local_node_id = $1 AND origin_identity = $2 AND object_id = $3 AND queue_state = 'QUEUED'
        LIMIT 1`,
      [localNodeId, originIdentity, objectId],
    );
    return result.rows[0] ? mapBundleQueue(result.rows[0]) : undefined;
  }

  async listQueued(localNodeId: ReyBeamLocalNodeId): Promise<readonly ReyBeamBundleQueueRecord[]> {
    const result = await this.db.query(
      `SELECT * FROM reybeam.bundle_queue
        WHERE local_node_id = $1 AND queue_state = 'QUEUED'
        ORDER BY queued_at`,
      [localNodeId],
    );
    return result.rows.map(mapBundleQueue);
  }

  async markState(
    localNodeId: ReyBeamLocalNodeId,
    bundleId: ReyBeamBundleId,
    state: ReyBeamBundleQueueState,
    patch: Readonly<{ readonly forwardedAt?: UtcInstant | null }>,
  ): Promise<void> {
    await this.db.query(
      `UPDATE reybeam.bundle_queue
          SET queue_state = $3,
              forwarded_at = COALESCE($4::timestamptz, forwarded_at)
        WHERE local_node_id = $1 AND bundle_id = $2`,
      [localNodeId, bundleId, state, patch.forwardedAt ?? null],
    );
  }
}

export function createPostgresReyBeamDurableStores(db: Db): ReyBeamDurableStores {
  return {
    inbox: new PostgresReyBeamInboxStore(db),
    outbox: new PostgresReyBeamOutboxStore(db),
    bundleStore: new PostgresReyBeamBundleStore(db),
    dedup: new PostgresReyBeamDedupIndex(db),
    pendingReceipts: new PostgresReyBeamPendingReceiptStore(db),
    quarantine: new PostgresReyBeamQuarantineStore(db),
  };
}

export async function acceptReyBeamIngressAtomic(
  pool: Pool,
  input: ReyBeamIngressAcceptInput,
): Promise<ReyBeamIngressAcceptOutcome> {
  return withTransaction(pool, async (client) => {
    const stores = createPostgresReyBeamDurableStores(client);
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))`, [
      input.localNodeId,
      `${input.originIdentity}|${input.objectId}`,
    ]);
    return acceptIngressAtomic(selectIngressAcceptStores(stores), input);
  });
}