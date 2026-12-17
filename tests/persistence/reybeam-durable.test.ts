import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../../packages/domain/src/time.ts';
import { FrozenClock } from '@solstice/config';
import { asReyBeamBundleId } from '../../packages/reybeam/src/ids.ts';
import {
  ReyBeamDurableCorruptionError,
  acceptIngressAtomic,
  asReyBeamEgressId,
  asReyBeamIngressId,
  asReyBeamLocalNodeId,
  durableContentHash,
  selectIngressAcceptStores,
} from '../../packages/reybeam/src/durable/relational/index.ts';
import {
  deliverBundleToPeerIngress,
  enqueueBundleWhenNoPath,
  forwardQueuedBundlesOnContact,
} from '../../packages/reybeam/src/transport/store-and-forward.ts';
import { openPersistenceSession } from '../../packages/persistence/src/index.ts';
import {
  acceptReyBeamIngressAtomic,
  createPostgresReyBeamDurableStores,
} from '../../packages/persistence/src/reybeam/pg-durable-stores.ts';
import { withTransaction } from '../../packages/persistence/src/postgres/write.ts';
import { persistenceAvailable, preparePersistence } from './helpers.ts';

const describePersistence = persistenceAvailable() ? describe : describe.skip;
const NOW = asUtcInstant('2026-12-14T16:30:00.000Z');
const NODE = asReyBeamLocalNodeId('node_pg_alpha');

const DIGEST_A = 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc';
const DIGEST_B = 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd';

describePersistence('ReyBeam Wave 1 durable ports (PostgreSQL)', () => {
  it('atomic accept and dedup survive a reconnect', async () => {
    const env = await preparePersistence();
    const session = openPersistenceSession(env);
    try {
      const pool = session.pools.customer;
      const canonical = '{"offline":"frame-1"}';
      const accepted = await acceptReyBeamIngressAtomic(pool, {
        localNodeId: NODE,
        ingressId: asReyBeamIngressId('pg_ing_1'),
        originIdentity: 'device:pg-origin',
        objectId: 'obj_pg_1',
        envelopeDigest: DIGEST_A,
        envelopeCanonical: canonical,
        now: NOW,
      });
      assert.equal(accepted.kind, 'accepted');

      const replay = await acceptReyBeamIngressAtomic(pool, {
        localNodeId: NODE,
        ingressId: asReyBeamIngressId('pg_ing_2'),
        originIdentity: 'device:pg-origin',
        objectId: 'obj_pg_1',
        envelopeDigest: DIGEST_A,
        envelopeCanonical: canonical,
        now: NOW,
      });
      assert.equal(replay.kind, 'duplicate');

      const restarted = createPostgresReyBeamDurableStores(pool);
      const rows = await restarted.inbox.list(NODE, 'ACCEPTED');
      assert.equal(rows.length, 1);
      assert.equal(rows[0]?.contentHash, durableContentHash(canonical));
    } finally {
      await session.close();
    }
  });

  it('quarantines envelope digest conflicts transactionally', async () => {
    const env = await preparePersistence();
    const session = openPersistenceSession(env);
    try {
      const pool = session.pools.customer;
      await acceptReyBeamIngressAtomic(pool, {
        localNodeId: NODE,
        ingressId: asReyBeamIngressId('pg_ing_a'),
        originIdentity: 'device:conflict',
        objectId: 'obj_conflict',
        envelopeDigest: DIGEST_A,
        envelopeCanonical: '{"v":1}',
        now: NOW,
      });
      const conflict = await acceptReyBeamIngressAtomic(pool, {
        localNodeId: NODE,
        ingressId: asReyBeamIngressId('pg_ing_b'),
        originIdentity: 'device:conflict',
        objectId: 'obj_conflict',
        envelopeDigest: DIGEST_B,
        envelopeCanonical: '{"v":2}',
        now: NOW,
      });
      assert.equal(conflict.kind, 'quarantined');
      const stores = createPostgresReyBeamDurableStores(pool);
      const quarantined = await stores.quarantine.list(NODE);
      assert.equal(quarantined.length, 1);
      assert.equal(quarantined[0]?.reasonCode, 'ENVELOPE_DIGEST_CONFLICT');
    } finally {
      await session.close();
    }
  });

  it('outbox and pending receipts recover after restart', async () => {
    const env = await preparePersistence();
    const session = openPersistenceSession(env);
    try {
      const pool = session.pools.customer;
      const stores = createPostgresReyBeamDurableStores(pool);
      const frame = '{"beam":"out-1"}';
      await stores.outbox.enqueue({
        localNodeId: NODE,
        egressId: asReyBeamEgressId('eg_1'),
        beamIdHex: 'beef01',
        frameCanonical: frame,
        contentHash: durableContentHash(frame),
        deliveryState: 'PENDING',
        attemptCount: 0,
        nextAttemptAt: NOW,
        lastAttemptAt: null,
        lockedBy: null,
        lockedAt: null,
        deliveredAt: null,
        createdAt: NOW,
      });
      const receiptCanon = '{"receipt":"transport"}';
      const staged = await stores.pendingReceipts.stage({
        localNodeId: NODE,
        receiptId: 'rcpt_pg_1',
        objectKey: 'device:conflict|obj_conflict',
        envelopeDigest: DIGEST_A,
        receiptCanonical: receiptCanon,
        contentHash: durableContentHash(receiptCanon),
        issuerIdentity: 'transport:hop-1',
        authorizedScope: 'TRANSPORT_DELIVERY',
        observationTime: NOW,
        pendingSince: NOW,
      });
      assert.equal(staged, 'staged');

      const reopened = createPostgresReyBeamDurableStores(pool);
      assert.equal((await reopened.outbox.list(NODE, 'PENDING')).length, 1);
      assert.equal((await reopened.pendingReceipts.listPending(NODE)).length, 1);
    } finally {
      await session.close();
    }
  });

  it('fails closed when stored content_hash does not match canonical', async () => {
    const env = await preparePersistence();
    const session = openPersistenceSession(env);
    try {
      const pool = session.pools.customer;
      const canonical = '{"tamper":"probe"}';
      await pool.query(
        `INSERT INTO reybeam.inbox (
           local_node_id, ingress_id, origin_identity, object_id, envelope_digest,
           envelope_canonical, content_hash, status, first_seen_at, attempt_count
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACCEPTED', $8::timestamptz, 0)`,
        [
          NODE,
          'pg_corrupt',
          'device:bad',
          'obj_bad',
          DIGEST_A,
          canonical,
          'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
          NOW,
        ],
      );
      const stores = createPostgresReyBeamDurableStores(pool);
      await assert.rejects(
        () => stores.inbox.get(NODE, asReyBeamIngressId('pg_corrupt')),
        ReyBeamDurableCorruptionError,
      );
    } finally {
      await session.close();
    }
  });

  it('uses domain acceptIngressAtomic through postgres stores in a transaction', async () => {
    const env = await preparePersistence();
    const session = openPersistenceSession(env);
    try {
      const pool = session.pools.customer;
      const outcome = await withTransaction(pool, async (client) => {
        const bundle = selectIngressAcceptStores(createPostgresReyBeamDurableStores(client));
        return acceptIngressAtomic(bundle, {
          localNodeId: asReyBeamLocalNodeId('node_tx'),
          ingressId: asReyBeamIngressId('tx_ing'),
          originIdentity: 'device:tx',
          objectId: 'obj_tx',
          envelopeDigest: DIGEST_A,
          envelopeCanonical: '{"tx":true}',
          now: NOW,
        });
      });
      assert.equal(outcome.kind, 'accepted');
    } finally {
      await session.close();
    }
  });

  it('store-and-forward bundle queue delivers after partition on postgres', async () => {
    const env = await preparePersistence();
    const session = openPersistenceSession(env);
    try {
      const pool = session.pools.customer;
      const relayNode = asReyBeamLocalNodeId('node_pg_relay');
      const peerNode = asReyBeamLocalNodeId('node_pg_peer');
      const relayStores = createPostgresReyBeamDurableStores(pool);
      const peerStores = createPostgresReyBeamDurableStores(pool);
      const partitionClock = new FrozenClock(asUtcInstant('2026-12-14T08:00:00.000Z'));

      const queued = await enqueueBundleWhenNoPath(
        relayStores.bundleStore,
        'partitioned',
        {
          localNodeId: relayNode,
          bundleId: asReyBeamBundleId('pg_bundle_sf_1'),
          originIdentity: 'device:pg-sf',
          objectId: 'obj_pg_sf_1',
          envelopeDigest: DIGEST_B,
          envelopeCanonical: '{"pg":"store-forward"}',
          applicationDeadline: asUtcInstant('2026-12-31T23:59:59.000Z'),
          transportLifetimeDeadline: asUtcInstant('2026-12-30T23:59:59.000Z'),
          now: partitionClock.now(),
        },
        partitionClock,
      );
      assert.equal(queued.kind, 'queued');

      const reconnectClock = new FrozenClock(asUtcInstant('2026-12-15T09:00:00.000Z'));
      await forwardQueuedBundlesOnContact(relayStores.bundleStore, reconnectClock, {
        localNodeId: relayNode,
        now: reconnectClock.now(),
        deliver: async (bundle) => {
          const peer = await deliverBundleToPeerIngress({
            peerStores,
            peerLocalNodeId: peerNode,
            ingressId: 'pg_sf_ing_1',
            bundle,
            now: reconnectClock.now(),
          });
          return peer.kind === 'duplicate' ? { kind: 'peer_duplicate' } : { kind: 'delivered' };
        },
      });

      const peerRows = await peerStores.inbox.list(peerNode, 'ACCEPTED');
      assert.equal(peerRows.length, 1);
      assert.equal(peerRows[0]?.contentHash, durableContentHash('{"pg":"store-forward"}'));
    } finally {
      await session.close();
    }
  });
});