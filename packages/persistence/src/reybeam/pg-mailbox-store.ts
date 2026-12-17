import type { Pool, PoolClient, QueryResultRow } from 'pg';

import type { UtcInstant } from '@solstice/domain';
import { sha256Hex } from '@solstice/security';
import {
  ReyBeamDedupDigestConflictError,
  asReyBeamEnvelopeDigest,
  canonicalMailboxObjectJson,
  createInMemoryReyBeamDedupStore,
  dedupIdentityFromMailboxObject,
  mailboxEnvelopeDigestFromApplication,
  mailboxObjectKeyFromApplication,
  parseReyBeamApplicationObject,
  planMailboxDelivery,
  type DeliverToIdentityMailboxInput,
  type ReyBeamEnvelopeDigest,
  type ReyBeamMailboxDeliveryOutcome,
  type ReyBeamMailboxDirection,
  type ReyBeamMailboxMessageRecord,
} from '@solstice/reybeam';
import { assertDurableContentHash } from '@solstice/reybeam/durable/relational';

type MailboxObjectKey = ReturnType<typeof mailboxObjectKeyFromApplication>;
import { withTransaction } from '../postgres/write.ts';

type Db = Pool | PoolClient;

function toInstant(value: Date | string): UtcInstant {
  return (value instanceof Date ? value.toISOString() : value) as UtcInstant;
}

function directionToSql(direction: ReyBeamMailboxDirection): 'INBOUND' | 'OUTBOUND' {
  return direction === 'inbound' ? 'INBOUND' : 'OUTBOUND';
}

function directionFromSql(value: string): ReyBeamMailboxDirection {
  if (value === 'INBOUND') {
    return 'inbound';
  }
  if (value === 'OUTBOUND') {
    return 'outbound';
  }
  throw new TypeError(`unknown ReyBeam mailbox direction ${value}`);
}

function mapMessageRow(row: QueryResultRow): ReyBeamMailboxMessageRecord {
  assertDurableContentHash(row.object_canonical, row.content_hash);
  const parsed = parseReyBeamApplicationObject(JSON.parse(row.object_canonical));
  if (!parsed.ok) {
    throw new Error(`reybeam mailbox row corrupt: ${parsed.detail}`);
  }
  return Object.freeze({
    direction: directionFromSql(row.direction),
    object: parsed.object,
    stored_at: toInstant(row.stored_at),
  });
}

async function hydrateDedupForObjectKey(
  db: Db,
  identity_ref: string,
  object_key: MailboxObjectKey,
): Promise<ReturnType<typeof createInMemoryReyBeamDedupStore>> {
  const dedup = createInMemoryReyBeamDedupStore();
  const result = await db.query(
    `SELECT envelope_digest, tombstone_reason, processed_at
       FROM reybeam.identity_mailbox_dedup
      WHERE identity_ref = $1 AND object_key = $2`,
    [identity_ref, String(object_key)],
  );
  const row = result.rows[0];
  if (!row) {
    return dedup;
  }
  const envelope_digest = asReyBeamEnvelopeDigest(row.envelope_digest);
  if (row.tombstone_reason) {
    const reason = row.tombstone_reason === 'spent' ? 'spent' : 'expired';
    dedup.putTombstone(
      Object.freeze({
        object_key,
        envelope_digest,
        reason,
        tombstoned_at: toInstant(row.processed_at),
      }),
    );
    return dedup;
  }
  dedup.putProcessedRecord(
    Object.freeze({
      object_key,
      envelope_digest,
      processed_at: toInstant(row.processed_at),
    }),
  );
  return dedup;
}

async function persistDedupRow(
  db: Db,
  identity_ref: string,
  object_key: MailboxObjectKey,
  envelope_digest: ReyBeamEnvelopeDigest,
  processed_at: UtcInstant,
  tombstone_reason: 'spent' | 'expired' | null,
): Promise<void> {
  await db.query(
    `INSERT INTO reybeam.identity_mailbox_dedup (
       identity_ref, object_key, envelope_digest, tombstone_reason, processed_at
     ) VALUES ($1, $2, $3, $4, $5::timestamptz)
     ON CONFLICT (identity_ref, object_key) DO UPDATE SET
       envelope_digest = EXCLUDED.envelope_digest,
       tombstone_reason = EXCLUDED.tombstone_reason,
       processed_at = EXCLUDED.processed_at`,
  [
    identity_ref,
    String(object_key),
    String(envelope_digest),
    tombstone_reason,
    processed_at,
  ],
  );
}

export class PostgresReyBeamIdentityMailboxStore {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async deliver(input: DeliverToIdentityMailboxInput): Promise<ReyBeamMailboxDeliveryOutcome> {
    const object_key = mailboxObjectKeyFromApplication(input.object);
    const identity = dedupIdentityFromMailboxObject(input.object);

    const dedup = await hydrateDedupForObjectKey(this.db, input.identity_ref, object_key);
    const plan = planMailboxDelivery(dedup, input.clock, input.object, input.delivered_at);

    if (plan.kind === 'dropped_expired') {
      await persistDedupRow(
        this.db,
        input.identity_ref,
        object_key,
        identity.envelope_digest,
        input.delivered_at,
        'expired',
      );
      return { kind: 'dropped_expired' };
    }
    if (plan.kind === 'duplicate') {
      return { kind: 'duplicate' };
    }
    if (plan.kind === 'digest_conflict') {
      throw new ReyBeamDedupDigestConflictError(
        identity.object_key,
        identity.envelope_digest,
        plan.existing_digest,
      );
    }

    const canonical = canonicalMailboxObjectJson(input.object);
    const content_hash = sha256Hex(canonical);
    const envelope_digest = mailboxEnvelopeDigestFromApplication(input.object);

    const insert = await this.db.query(
      `INSERT INTO reybeam.identity_mailbox_message (
         identity_ref, direction, object_key, envelope_digest, object_id,
         object_canonical, content_hash, stored_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz)
       ON CONFLICT (identity_ref, direction, object_key) DO NOTHING`,
      [
        input.identity_ref,
        directionToSql(input.direction),
        String(object_key),
        String(envelope_digest),
        input.object.objectId,
        canonical,
        content_hash,
        input.delivered_at,
      ],
    );

    if (insert.rowCount === 0) {
      return { kind: 'duplicate' };
    }

    await persistDedupRow(
      this.db,
      input.identity_ref,
      object_key,
      identity.envelope_digest,
      input.delivered_at,
      null,
    );

    return Object.freeze({ kind: 'stored', direction: input.direction });
  }

  async listMessages(
    identity_ref: string,
    direction: ReyBeamMailboxDirection,
  ): Promise<readonly ReyBeamMailboxMessageRecord[]> {
    const result = await this.db.query(
      `SELECT direction, object_canonical, stored_at
         FROM reybeam.identity_mailbox_message
        WHERE identity_ref = $1 AND direction = $2
        ORDER BY stored_at`,
      [identity_ref, directionToSql(direction)],
    );
    return Object.freeze(result.rows.map(mapMessageRow));
  }
}

export async function deliverReyBeamIdentityMailbox(
  pool: Pool,
  input: DeliverToIdentityMailboxInput,
): Promise<ReyBeamMailboxDeliveryOutcome> {
  return withTransaction(pool, async (client) => {
    const object_key = mailboxObjectKeyFromApplication(input.object);
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))`, [
      input.identity_ref,
      String(object_key),
    ]);
    const store = new PostgresReyBeamIdentityMailboxStore(client);
    return store.deliver(input);
  });
}

export function createPostgresReyBeamIdentityMailboxStore(db: Db): PostgresReyBeamIdentityMailboxStore {
  return new PostgresReyBeamIdentityMailboxStore(db);
}