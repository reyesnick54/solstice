import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
  REYBEAM_WAVE4_MESSAGING_RELEASE_GATE_MARKER,
  createMessagingSimulator,
  evaluateReyBeamWave4MessagingReleaseGate,
  plaintextBytesForReleaseGateFixture,
  sealMessagingContentForSimulation,
  syntheticWave4MessagingReleaseGateBaseline,
} from '../src/index.ts';

function baselineAdapter(livePush = false, liveNetwork = false) {
  return createMessagingSimulator({
    adapter_id: livePush || liveNetwork ? 'messaging-live-violation' : 'messaging-sim-gate',
    live_push_provider_reachable: livePush,
    live_network_reachable: liveNetwork,
    approved_senders: ['sender.alice'],
  }).metadata;
}

describe('ReyBeam Wave 4 messaging release gate', () => {
  it('passes on a synthetic baseline bundle', () => {
    const gate = evaluateReyBeamWave4MessagingReleaseGate(
      syntheticWave4MessagingReleaseGateBaseline(baselineAdapter()),
    );
    assert.equal(gate.marker, REYBEAM_WAVE4_MESSAGING_RELEASE_GATE_MARKER);
    assert.equal(gate.passed, true, JSON.stringify(gate.violations));
  });

  it('fails when a live push provider is reachable', () => {
    const input = syntheticWave4MessagingReleaseGateBaseline(baselineAdapter(true, false));
    const gate = evaluateReyBeamWave4MessagingReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'LIVE_PUSH_OR_NETWORK_REACHABLE'), true);
  });

  it('fails when live network is reachable', () => {
    const input = syntheticWave4MessagingReleaseGateBaseline(baselineAdapter(false, true));
    const gate = evaluateReyBeamWave4MessagingReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'LIVE_PUSH_OR_NETWORK_REACHABLE'), true);
  });

  it('fails when message content is not end-to-end encrypted', () => {
    const input = Object.freeze({
      ...syntheticWave4MessagingReleaseGateBaseline(baselineAdapter()),
      outbound_content_samples: Object.freeze([plaintextBytesForReleaseGateFixture()]),
    });
    const gate = evaluateReyBeamWave4MessagingReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'MESSAGE_NOT_E2E_ENCRYPTED'), true);
  });

  it('fails when plaintext reaches a relay', () => {
    const plaintext = plaintextBytesForReleaseGateFixture();
    const input = Object.freeze({
      ...syntheticWave4MessagingReleaseGateBaseline(baselineAdapter()),
      content_observations: Object.freeze([
        Object.freeze({
          site: 'relay' as const,
          bytes_observed: plaintext,
          classified_as: 'plaintext' as const,
        }),
      ]),
    });
    const gate = evaluateReyBeamWave4MessagingReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'PLAINTEXT_AT_RELAY'), true);
  });

  it('fails when plaintext or ciphertext reaches the global plane', () => {
    const sealed = sealMessagingContentForSimulation(
      Uint8Array.from(Buffer.from('global-plane-test', 'utf8')),
    );
    const plaintextGate = evaluateReyBeamWave4MessagingReleaseGate(
      Object.freeze({
        ...syntheticWave4MessagingReleaseGateBaseline(baselineAdapter()),
        content_observations: Object.freeze([
          Object.freeze({
            site: 'global_plane' as const,
            bytes_observed: plaintextBytesForReleaseGateFixture(),
            classified_as: 'plaintext' as const,
          }),
        ]),
      }),
    );
    assert.equal(plaintextGate.passed, false);
    assert.equal(
      plaintextGate.violations.some((row) => row.code === 'PLAINTEXT_AT_GLOBAL_PLANE'),
      true,
    );

    const ciphertextGate = evaluateReyBeamWave4MessagingReleaseGate(
      Object.freeze({
        ...syntheticWave4MessagingReleaseGateBaseline(baselineAdapter()),
        content_observations: Object.freeze([
          Object.freeze({
            site: 'global_plane' as const,
            bytes_observed: sealed,
            classified_as: 'cose_encrypt0' as const,
          }),
        ]),
      }),
    );
    assert.equal(ciphertextGate.passed, false);
    assert.equal(
      ciphertextGate.violations.some((row) => row.code === 'PLAINTEXT_AT_GLOBAL_PLANE'),
      true,
    );
  });

  it('fails on a non-Kernel settlement path for money requests', () => {
    const input = Object.freeze({
      ...syntheticWave4MessagingReleaseGateBaseline(baselineAdapter()),
      settlement_attempts: Object.freeze([
        Object.freeze({
          path_id: 'reybeam/messaging-direct-settle',
          intent_materialized: true,
          kernel_submitted: false,
          journal_posted: true,
        }),
      ]),
    });
    const gate = evaluateReyBeamWave4MessagingReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'NON_CANONICAL_SETTLEMENT_PATH'), true);
  });

  it('fails when an unapproved sender delivery is observed', () => {
    const input = Object.freeze({
      ...syntheticWave4MessagingReleaseGateBaseline(baselineAdapter()),
      unapproved_sender_delivery_observed: true,
    });
    const gate = evaluateReyBeamWave4MessagingReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'UNAPPROVED_SENDER_DELIVERED'), true);
  });

  it('accepts only the canonical Wave 2 settlement path id', () => {
    assert.equal(REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID, 'reybeam/wave2/kernel-ledger');
  });
});