import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { acceptIngressAtomic, selectIngressAcceptStores } from './accept-ingress.ts';
import { durableContentHash } from './integrity.ts';
import { createInMemoryReyBeamDurableStores } from './memory-stores.ts';
import {
  asReyBeamIngressId,
  asReyBeamLocalNodeId,
} from './records.ts';

const NOW = asUtcInstant('2026-12-14T16:00:00.000Z');
const NODE = asReyBeamLocalNodeId('node_alpha');

const DIGEST_A = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const DIGEST_B = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

function ingressInput(
  ingressId: string,
  objectId: string,
  digest: string,
  canonical: string,
) {
  return {
    localNodeId: NODE,
    ingressId: asReyBeamIngressId(ingressId),
    originIdentity: 'device:origin-1',
    objectId,
    envelopeDigest: digest,
    envelopeCanonical: canonical,
    now: NOW,
  };
}

describe('ReyBeam acceptIngressAtomic (in-memory)', () => {
  it('accepts a first ingress and deduplicates an identical replay', async () => {
    const stores = createInMemoryReyBeamDurableStores();
    const accept = selectIngressAcceptStores(stores);
    const canonical = '{"object":"msg-1"}';
    const first = await acceptIngressAtomic(
      accept,
      ingressInput('ing_1', 'obj_1', DIGEST_A, canonical),
    );
    assert.equal(first.kind, 'accepted');
    const replay = await acceptIngressAtomic(
      accept,
      ingressInput('ing_2', 'obj_1', DIGEST_A, canonical),
    );
    assert.equal(replay.kind, 'duplicate');
    if (replay.kind === 'duplicate') {
      assert.equal(replay.firstIngressId, 'ing_1');
    }
  });

  it('quarantines digest conflicts for the same object key', async () => {
    const stores = createInMemoryReyBeamDurableStores();
    const accept = selectIngressAcceptStores(stores);
    await acceptIngressAtomic(accept, ingressInput('ing_a', 'obj_conflict', DIGEST_A, '{"v":1}'));
    const conflict = await acceptIngressAtomic(
      accept,
      ingressInput('ing_b', 'obj_conflict', DIGEST_B, '{"v":2}'),
    );
    assert.equal(conflict.kind, 'quarantined');
    if (conflict.kind === 'quarantined') {
      assert.equal(conflict.reasonCode, 'ENVELOPE_DIGEST_CONFLICT');
    }
    const quarantined = await stores.quarantine.list(NODE);
    assert.equal(quarantined.length, 1);
    const inbox = await stores.inbox.list(NODE, 'QUARANTINED');
    assert.equal(inbox.length, 1);
  });

  it('records content hash on accepted rows', async () => {
    const stores = createInMemoryReyBeamDurableStores();
    const accept = selectIngressAcceptStores(stores);
    const canonical = '{"probe":true}';
    await acceptIngressAtomic(accept, ingressInput('ing_hash', 'obj_hash', DIGEST_A, canonical));
    const row = await stores.inbox.get(NODE, asReyBeamIngressId('ing_hash'));
    assert.ok(row);
    assert.equal(row.contentHash, durableContentHash(canonical));
  });
});