import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asReyBeamNodeId } from '../ids.ts';
import { meshRelayIdentityUnchanged } from '../transport/transport-relay-frame.ts';
import {
  buildObjectExchangeFrame,
  ReyBeamBleMeshSimulator,
  type ReyBeamBleMeshSimulatorConfig,
} from './ble-sim.ts';

const DIGEST_A =
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as const;
const DIGEST_B =
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' as const;

function pairedMeshConfig(overrides: Partial<ReyBeamBleMeshSimulatorConfig> = {}): ReyBeamBleMeshSimulatorConfig {
  return Object.freeze({
    seed: 0xbea001,
    max_ticks_per_step: 64,
    nodes: Object.freeze({
      alpha: Object.freeze({ reybeam_enabled: true, relay_authorized: true }),
      beta: Object.freeze({ reybeam_enabled: true, relay_authorized: true }),
    }),
    links: Object.freeze([
      Object.freeze({
        link_id: 'alpha-beta',
        a: asReyBeamNodeId('alpha'),
        b: asReyBeamNodeId('beta'),
        up: true,
        latency_ticks: 1,
        bandwidth_bytes_per_tick: 2048,
        loss_probability: 0,
      }),
    ]),
    ...overrides,
  });
}

function runExchange(sim: ReyBeamBleMeshSimulator): void {
  const alpha = sim.adapter(asReyBeamNodeId('alpha'));
  const beta = sim.adapter(asReyBeamNodeId('beta'));
  const frame = buildObjectExchangeFrame({
    frame_id: 'frame-exchange-1',
    object_id: 'object-exchange-1',
    object_key: 'key-exchange-1',
    envelope_digest: DIGEST_A,
    origin_node_id: 'alpha',
    destination_node_id: 'beta',
    payload_utf8: 'offline-object-bytes',
  });
  const send = alpha.send(frame);
  assert.equal(send.status, 'QUEUED');
  sim.runUntilIdle();
  const inbound = beta.drainInbound();
  assert.equal(inbound.length, 1);
  assert.equal(inbound[0]!.frame.envelope_digest, DIGEST_A);
  assert.equal(meshRelayIdentityUnchanged(frame, inbound[0]!.frame), true);
}

describe('ReyBeam BLE mesh simulator', () => {
  it('delivers an object between two connected ReyBeam nodes', () => {
    const sim = new ReyBeamBleMeshSimulator(pairedMeshConfig());
    runExchange(sim);
  });

  it('keeps the object queued when a partition blocks delivery', () => {
    const sim = new ReyBeamBleMeshSimulator(
      pairedMeshConfig({
        partitions: Object.freeze([
          Object.freeze({
            partition_id: 'split-alpha-beta',
            side_a: Object.freeze([asReyBeamNodeId('alpha')]),
            side_b: Object.freeze([asReyBeamNodeId('beta')]),
            active: true,
          }),
        ]),
      }),
    );
    const alpha = sim.adapter(asReyBeamNodeId('alpha'));
    const beta = sim.adapter(asReyBeamNodeId('beta'));
    const frame = buildObjectExchangeFrame({
      frame_id: 'frame-partitioned',
      object_id: 'object-partitioned',
      object_key: 'key-partitioned',
      envelope_digest: DIGEST_B,
      origin_node_id: 'alpha',
      destination_node_id: 'beta',
      payload_utf8: 'stuck-in-queue',
    });
    assert.equal(alpha.send(frame).status, 'QUEUED');
    sim.runUntilIdle();
    assert.equal(alpha.outboundQueuedCount(), 1);
    assert.equal(beta.drainInbound().length, 0);
    assert.equal(beta.outboundQueuedCount(), 0);
  });

  it('reproduces the same event trace for the same seed', () => {
    const config = pairedMeshConfig({ seed: 0xdecaf12 });
    const first = new ReyBeamBleMeshSimulator(config);
    runExchange(first);
    const second = new ReyBeamBleMeshSimulator(config);
    runExchange(second);
    assert.equal(first.traceDigest(), second.traceDigest());
    assert.deepEqual(first.eventsSnapshot(), second.eventsSnapshot());
  });
});