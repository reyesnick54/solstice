import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
  REYBEAM_WAVE3_RELEASE_GATE_MARKER,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamTransportProfile,
  createBleTransportSimulator,
  evaluateReyBeamWave3ReleaseGate,
  syntheticWave3ReleaseGateBaseline,
} from '../src/index.ts';

const DIGEST_A = asReyBeamEnvelopeDigest(
  'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
);
const DIGEST_B = asReyBeamEnvelopeDigest(
  '3a6eb0790f39ac87c94f39116841e5b10ca1f87970ae85b740b12ce574d9df6b',
);

function baselineAdapter(live = false) {
  return createBleTransportSimulator(
    {
      adapter_id: live ? 'ble-live-violation' : 'ble-sim-gate',
      domain: asReyBeamDomain('device.alice.offline'),
      profile: asReyBeamTransportProfile('ble-sim-v0'),
    },
    { live_dependency_reachable: live },
  ).metadata;
}

describe('ReyBeam Wave 3 transport release gate', () => {
  it('passes on a synthetic baseline bundle', () => {
    const gate = evaluateReyBeamWave3ReleaseGate(
      syntheticWave3ReleaseGateBaseline(baselineAdapter(), DIGEST_A),
    );
    assert.equal(gate.marker, REYBEAM_WAVE3_RELEASE_GATE_MARKER);
    assert.equal(gate.passed, true, JSON.stringify(gate.violations));
  });

  it('fails when a live radio or network dependency is reachable', () => {
    const input = syntheticWave3ReleaseGateBaseline(baselineAdapter(true), DIGEST_A);
    const gate = evaluateReyBeamWave3ReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'LIVE_DEPENDENCY_REACHABLE'), true);
  });

  it('fails when economic values are not synthetic', () => {
    const input = Object.freeze({
      ...syntheticWave3ReleaseGateBaseline(baselineAdapter(), DIGEST_A),
      economic_values_synthetic: false,
    });
    const gate = evaluateReyBeamWave3ReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'NON_SYNTHETIC_VALUE'), true);
  });

  it('fails on a non-Kernel settlement path', () => {
    const input = Object.freeze({
      ...syntheticWave3ReleaseGateBaseline(baselineAdapter(), DIGEST_A),
      settlement_attempts: Object.freeze([
        Object.freeze({
          path_id: 'reybeam/offline-ledger-bypass',
          intent_materialized: true,
          kernel_submitted: false,
          journal_posted: true,
        }),
      ]),
    });
    const gate = evaluateReyBeamWave3ReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'NON_CANONICAL_SETTLEMENT_PATH'), true);
  });

  it('fails when envelope_digest changes end to end', () => {
    const input = Object.freeze({
      ...syntheticWave3ReleaseGateBaseline(baselineAdapter(), DIGEST_A),
      envelope_digest_trace: Object.freeze([DIGEST_A, DIGEST_B]),
    });
    const gate = evaluateReyBeamWave3ReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'ENVELOPE_DIGEST_ALTERED'), true);
  });

  it('fails when a non-participating node relays', () => {
    const input = Object.freeze({
      ...syntheticWave3ReleaseGateBaseline(baselineAdapter(), DIGEST_A),
      relay_events: Object.freeze([
        Object.freeze({ relay_node_participant: false, relay_attempted: true }),
      ]),
    });
    const gate = evaluateReyBeamWave3ReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'NON_PARTICIPANT_RELAY'), true);
  });

  it('accepts only the canonical Wave 2 settlement path id', () => {
    assert.equal(REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID, 'reybeam/wave2/kernel-ledger');
  });
});