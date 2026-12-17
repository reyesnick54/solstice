import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import { asReyBeamBundleId } from '../ids.ts';
import {
  asReyBeamIngressId,
  asReyBeamLocalNodeId,
  createInMemoryReyBeamDurableStores,
} from '../durable/relational/index.ts';
import {
  deliverBundleToPeerIngress,
  enqueueBundleWhenNoPath,
  forwardQueuedBundlesOnContact,
} from './store-and-forward.ts';

const RELAY_NODE = asReyBeamLocalNodeId('node_relay_alpha');
const PEER_NODE = asReyBeamLocalNodeId('node_peer_beta');
const DIGEST_A = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const CANONICAL_A = '{"reybeam":"partition-fixture"}';
const APP_DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');
const TRANSPORT_DEADLINE = asUtcInstant('2026-12-30T23:59:59.000Z');

function bundleInput(bundleId: string, now: string) {
  return Object.freeze({
    localNodeId: RELAY_NODE,
    bundleId: asReyBeamBundleId(bundleId),
    originIdentity: 'device:origin-partition',
    objectId: 'obj_partition_1',
    envelopeDigest: DIGEST_A,
    envelopeCanonical: CANONICAL_A,
    applicationDeadline: APP_DEADLINE,
    transportLifetimeDeadline: TRANSPORT_DEADLINE,
    now: asUtcInstant(now),
  });
}

describe('ReyBeam store-and-forward bundle store', () => {
  it('delivers an object queued during a partition after reconnect', async () => {
    const relayStores = createInMemoryReyBeamDurableStores();
    const peerStores = createInMemoryReyBeamDurableStores();
    let clock = new FrozenClock(asUtcInstant('2026-12-14T10:00:00.000Z'));

    const queued = await enqueueBundleWhenNoPath(
      relayStores.bundleStore,
      'partitioned',
      bundleInput('bundle_partition_1', clock.now()),
      clock,
    );
    assert.equal(queued.kind, 'queued');

    clock = new FrozenClock(asUtcInstant('2026-12-15T12:00:00.000Z'));
    let ingressSeq = 0;
    const forward = await forwardQueuedBundlesOnContact(relayStores.bundleStore, clock, {
      localNodeId: RELAY_NODE,
      now: clock.now(),
      deliver: async (bundle) => {
        ingressSeq += 1;
        const peer = await deliverBundleToPeerIngress({
          peerStores,
          peerLocalNodeId: PEER_NODE,
          ingressId: `ing_peer_${ingressSeq}`,
          bundle,
          now: clock.now(),
        });
        return peer.kind === 'duplicate' ? { kind: 'peer_duplicate' } : { kind: 'delivered' };
      },
    });

    assert.deepEqual(forward.forwarded, [asReyBeamBundleId('bundle_partition_1')]);
    assert.equal(forward.expired_dropped.length, 0);

    const peerInbox = await peerStores.inbox.list(PEER_NODE, 'ACCEPTED');
    assert.equal(peerInbox.length, 1);
    assert.equal(peerInbox[0]?.envelopeDigest, DIGEST_A);
    assert.equal(peerInbox[0]?.envelopeCanonical, CANONICAL_A);
  });

  it('drops an expired bundle and never forwards it on contact', async () => {
    const relayStores = createInMemoryReyBeamDurableStores();
    const clock = new FrozenClock(asUtcInstant('2026-12-14T10:00:00.000Z'));

    const queued = await enqueueBundleWhenNoPath(
      relayStores.bundleStore,
      'partitioned',
      {
        ...bundleInput('bundle_expired_1', clock.now()),
        applicationDeadline: asUtcInstant('2026-12-14T12:00:00.000Z'),
        transportLifetimeDeadline: asUtcInstant('2026-12-14T12:00:00.000Z'),
      },
      clock,
    );
    assert.equal(queued.kind, 'queued');

    const afterExpiry = new FrozenClock(asUtcInstant('2026-12-14T13:00:00.000Z'));
    let deliverCalls = 0;
    const forward = await forwardQueuedBundlesOnContact(relayStores.bundleStore, afterExpiry, {
      localNodeId: RELAY_NODE,
      now: afterExpiry.now(),
      deliver: async () => {
        deliverCalls += 1;
        return { kind: 'delivered' };
      },
    });

    assert.equal(deliverCalls, 0);
    assert.deepEqual(forward.expired_dropped, [asReyBeamBundleId('bundle_expired_1')]);
    assert.equal(forward.forwarded.length, 0);

    const stillQueued = await relayStores.bundleStore.listQueued(RELAY_NODE);
    assert.equal(stillQueued.length, 0);
    const dropped = await relayStores.bundleStore.get(RELAY_NODE, asReyBeamBundleId('bundle_expired_1'));
    assert.equal(dropped?.queueState, 'EXPIRED_DROPPED');
  });

  it('never produces duplicate delivery when the same contact is replayed', async () => {
    const relayStores = createInMemoryReyBeamDurableStores();
    const peerStores = createInMemoryReyBeamDurableStores();
    const clock = new FrozenClock(asUtcInstant('2026-12-14T10:00:00.000Z'));

    await enqueueBundleWhenNoPath(
      relayStores.bundleStore,
      'partitioned',
      bundleInput('bundle_dedup_1', clock.now()),
      clock,
    );

    const deliverOnce = async () => {
      const queued = await relayStores.bundleStore.listQueued(RELAY_NODE);
      assert.equal(queued.length, 1);
      const bundle = queued[0]!;
      const peer = await deliverBundleToPeerIngress({
        peerStores,
        peerLocalNodeId: PEER_NODE,
        ingressId: asReyBeamIngressId('ing_replay_contact'),
        bundle,
        now: clock.now(),
      });
      return peer.kind === 'duplicate' ? { kind: 'peer_duplicate' as const } : { kind: 'delivered' as const };
    };

    const firstContact = await forwardQueuedBundlesOnContact(relayStores.bundleStore, clock, {
      localNodeId: RELAY_NODE,
      now: clock.now(),
      deliver: deliverOnce,
    });
    assert.equal(firstContact.forwarded.length, 1);

    const replayPeer = await deliverBundleToPeerIngress({
      peerStores,
      peerLocalNodeId: PEER_NODE,
      ingressId: asReyBeamIngressId('ing_replay_contact_2'),
      bundle: (await relayStores.bundleStore.get(RELAY_NODE, asReyBeamBundleId('bundle_dedup_1')))!,
      now: clock.now(),
    });
    assert.equal(replayPeer.kind, 'duplicate');

    const peerInbox = await peerStores.inbox.list(PEER_NODE, 'ACCEPTED');
    assert.equal(peerInbox.length, 1);
    assert.equal((await peerStores.dedup.getByObjectKey(PEER_NODE, 'device:origin-partition', 'obj_partition_1'))?.envelopeDigest, DIGEST_A);
  });
});