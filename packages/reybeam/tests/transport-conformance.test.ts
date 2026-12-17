import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  REYBEAM_TRANSPORT_CONFORMANCE_QUALIFIED,
  asReyBeamBundleId,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamTransportProfile,
  createBleTransportSimulator,
  createLinkedBleTransportPair,
  encodeTransportWireFrame,
  runReyBeamBorrowedLinkTransportConformanceSuite,
  type TransportWireFrame,
} from '../src/index.ts';

const FIXTURE_DIGEST = asReyBeamEnvelopeDigest(
  'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
);

function conformanceFixtureFrame(): TransportWireFrame {
  const frame: TransportWireFrame = Object.freeze({
    schema_version: 1,
    frame_id: '',
    bundle_id: asReyBeamBundleId('bundle:test'),
    object_id: asReyBeamObjectId('rbobj:test:0001'),
    envelope_digest: FIXTURE_DIGEST,
    fragment_index: 0,
    fragment_total: 1,
    hop_remaining: 2,
    ingress_domain: asReyBeamDomain('device.alice.offline'),
    egress_domain: asReyBeamDomain('device.bob.offline'),
    relay_node_domain: asReyBeamDomain('device.alice.offline'),
    selected_profile: asReyBeamTransportProfile('ble-sim-v0'),
    transport_scope: 'LOCAL_QUEUED',
    observed_at: asUtcInstant('2026-12-17T12:00:00.000Z'),
    payload: Uint8Array.from(Buffer.from('fixture', 'utf8')),
  });
  const encoded = encodeTransportWireFrame(frame);
  return Object.freeze({ ...frame, frame_id: encoded.frame_id });
}

describe('ReyBeam Wave 3 transport conformance suite', () => {
  it('qualifies the BLE simulator adapter', async () => {
    const port = createBleTransportSimulator({
      adapter_id: 'ble-sim-conformance',
      domain: asReyBeamDomain('device.alice.offline'),
    });
    const suite = await runReyBeamBorrowedLinkTransportConformanceSuite(port);
    assert.equal(suite.marker, REYBEAM_TRANSPORT_CONFORMANCE_QUALIFIED);
    assert.equal(suite.qualified, true, JSON.stringify(suite.cases));
    assert.equal(
      suite.cases.every((row) => row.passed),
      true,
    );
  });

  it('delivers frames across a linked BLE pair without altering envelope_digest', async () => {
    const { left, right } = createLinkedBleTransportPair(
      { adapter_id: 'ble-left', domain: asReyBeamDomain('device.alice.offline') },
      { adapter_id: 'ble-right', domain: asReyBeamDomain('device.bob.offline') },
    );
    const frame = conformanceFixtureFrame();
    const transmit = await left.transmit(frame);
    assert.equal(transmit.ok, true);
    if (!transmit.ok) {
      throw new Error('expected transmit ok');
    }
    assert.equal(transmit.frames_delivered, 1);
    const received = await right.receive();
    assert.ok(received);
    assert.equal(received.envelope_digest, frame.envelope_digest);
    assert.equal(received.frame_id, frame.frame_id);
  });
});