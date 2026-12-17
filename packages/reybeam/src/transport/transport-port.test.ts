import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  asReyBeamTransportProfile,
} from '../ids.ts';
import {
  createPairedInMemoryReyBeamTransportAdapters,
} from '../testing/in-memory-transport-adapter.ts';
import { runReyBeamTransportConformanceSuite } from './transport-conformance.ts';
import {
  asReyBeamTransportPeerId,
  freezeReyBeamFramedObject,
  type ReyBeamFramedObject,
} from './transport-port.ts';

const TRANSPORT_PORT_SOURCE = readFileSync(join(import.meta.dirname, 'transport-port.ts'), 'utf8');

function fixtureFrame(): ReyBeamFramedObject {
  return freezeReyBeamFramedObject({
    object_id: asReyBeamObjectId('obj-transport-conformance'),
    object_key: asReyBeamObjectKey('key-transport-conformance'),
    envelope_digest: asReyBeamEnvelopeDigest('digest-conformance-abc'),
    frame_bytes: new Uint8Array([0x01, 0x02, 0x03, 0x04]),
  });
}

describe('ReyBeam transport port contract', () => {
  it('declares a domain-only surface without radio or network dependencies', () => {
    const forbiddenImports = [
      /from\s+['"]node:net['"]/,
      /from\s+['"]node:dgram['"]/,
      /from\s+['"]node:bluetooth/i,
      /from\s+['"]@solstice\/permissions/,
    ];
    for (const pattern of forbiddenImports) {
      assert.equal(pattern.test(TRANSPORT_PORT_SOURCE), false, String(pattern));
    }
    assert.equal(/\bfetch\s*\(/.test(TRANSPORT_PORT_SOURCE), false);
    assert.equal(/new\s+WebSocket\s*\(/.test(TRANSPORT_PORT_SOURCE), false);
    assert.match(TRANSPORT_PORT_SOURCE, /liveConnectivity: false/);
    assert.match(TRANSPORT_PORT_SOURCE, /REYBEAM_TRANSPORT_PORT/);
  });

  it('runs the conformance harness against the in-memory fake adapter', () => {
    const profile = asReyBeamTransportProfile('store-and-forward-sim');
    const pair = createPairedInMemoryReyBeamTransportAdapters({
      local_peer_id: 'peer-alpha',
      remote_peer_id: 'peer-beta',
      local_domain: asReyBeamDomain('alpha.mesh'),
      remote_domain: asReyBeamDomain('beta.mesh'),
      profile,
    });
    const report = runReyBeamTransportConformanceSuite({
      adapter_label: 'in-memory-transport',
      port: pair.local,
      counterparty_port: pair.remote,
      local_peer_id: pair.local_peer.peer_id,
      remote_peer_id: pair.remote_peer.peer_id,
      profile,
      fixture_frame: fixtureFrame(),
      opened_at: '2026-12-17T07:30:00Z',
    });
    assert.equal(report.qualified, true, JSON.stringify(report.checks, null, 2));
  });

  it('delivers frames peer-to-peer without altering envelope_digest', () => {
    const profile = asReyBeamTransportProfile('low-power-sim');
    const pair = createPairedInMemoryReyBeamTransportAdapters({
      local_peer_id: 'peer-send',
      remote_peer_id: 'peer-recv',
      local_domain: asReyBeamDomain('send.mesh'),
      remote_domain: asReyBeamDomain('recv.mesh'),
      profile,
    });
    const frame = fixtureFrame();
    const openedAt = asUtcInstant('2026-12-17T08:00:00Z');

    const senderSession = pair.local.openSession({
      local_peer_id: asReyBeamTransportPeerId('peer-send'),
      remote_peer_id: asReyBeamTransportPeerId('peer-recv'),
      profile,
      opened_at: openedAt,
    });
    assert.equal(senderSession.ok, true);
    if (!senderSession.ok) {
      return;
    }

    const receiverSession = pair.remote.openSession({
      local_peer_id: asReyBeamTransportPeerId('peer-recv'),
      remote_peer_id: asReyBeamTransportPeerId('peer-send'),
      profile,
      opened_at: openedAt,
    });
    assert.equal(receiverSession.ok, true);
    if (!receiverSession.ok) {
      return;
    }

    const sent = pair.local.send({
      session_id: senderSession.session.session_id,
      frame,
    });
    assert.equal(sent.ok, true);

    const received = pair.remote.receive({
      session_id: receiverSession.session.session_id,
    });
    assert.equal(received.ok, true);
    if (!received.ok) {
      return;
    }
    assert.equal(received.frame.envelope_digest, frame.envelope_digest);
    assert.equal(received.frame.object_key, frame.object_key);
    assert.deepEqual(received.frame.frame_bytes, frame.frame_bytes);
  });
});