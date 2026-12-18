import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
  REYBEAM_WAVE5_MASTER_RELEASE_GATE_MARKER,
  ReyBeamInfrastructureKillSwitchRegistry,
  allReyBeamWave1InvariantsHeld,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamTransportProfile,
  buildMasterReleaseGateInputFromFullStack,
  captureReyBeamSimulationPosture,
  createBleTransportSimulator,
  createInMemoryReyBeamDedupStore,
  createMessagingSimulator,
  evaluateReyBeamMasterReleaseGate,
  plaintextBytesForReleaseGateFixture,
  sealMessagingContentForSimulation,
  syntheticWave3ReleaseGateBaseline,
  syntheticWave4MessagingReleaseGateBaseline,
  EMPTY_REYBEAM_DURABLE_SNAPSHOT,
  checkReyBeamWave1Invariants,
} from '../src/index.ts';

const DIGEST = asReyBeamEnvelopeDigest(
  'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
);
const NOW = asUtcInstant('2026-01-01T00:00:00.000Z');

function baselineGateInput() {
  const bleMeta = createBleTransportSimulator(
    {
      adapter_id: 'ble-sim-master-gate',
      domain: asReyBeamDomain('device.alice.offline'),
      profile: asReyBeamTransportProfile('ble-sim-v0'),
    },
    { live_dependency_reachable: false },
  ).metadata;
  const messagingMeta = createMessagingSimulator({
    adapter_id: 'messaging-sim-master-gate',
    approved_senders: ['sender.alice'],
  }).metadata;
  const sealed = sealMessagingContentForSimulation(
    Uint8Array.from(Buffer.from('master-gate-baseline', 'utf8')),
  );
  const killRegistry = new ReyBeamInfrastructureKillSwitchRegistry();
  const engaged = killRegistry.engage({
    scope: 'relay_mesh',
    target: 'sim',
    reason: 'baseline',
    actor_kind: 'SYSTEM',
    engaged_at: String(NOW),
  });
  return buildMasterReleaseGateInputFromFullStack({
    wave1_invariants: checkReyBeamWave1Invariants(EMPTY_REYBEAM_DURABLE_SNAPSHOT),
    wave3: syntheticWave3ReleaseGateBaseline(bleMeta, DIGEST),
    wave4: Object.freeze({
      ...syntheticWave4MessagingReleaseGateBaseline(messagingMeta),
      outbound_content_samples: Object.freeze([sealed]),
    }),
    transfer_minor_units: 100n,
    per_device_cap_minor_units: 100_000n,
    ledger_debited_minor: 100n,
    ledger_credited_minor: 100n,
    double_spend_probe: Object.freeze({
      store: createInMemoryReyBeamDedupStore(),
      identity: Object.freeze({
        object_key: 'obj:master-gate' as never,
        envelope_digest: DIGEST,
      }),
      now: NOW,
    }),
    kill_switch_posture: Object.freeze({
      registry: killRegistry,
      engaged_kill_switch_id: engaged.kill_switch_id,
    }),
  });
}

describe('ReyBeam Wave 5 master release gate', () => {
  it('passes on a synthetic full-stack baseline bundle', () => {
    const gate = evaluateReyBeamMasterReleaseGate(baselineGateInput());
    assert.equal(gate.marker, REYBEAM_WAVE5_MASTER_RELEASE_GATE_MARKER);
    assert.equal(gate.passed, true, JSON.stringify(gate.violations));
    assert.equal(captureReyBeamSimulationPosture().environment, 'simulation');
    assert.equal(allReyBeamWave1InvariantsHeld(gateInputWave1()), true);
  });

  it('fails when a compile-time live flag posture is planted enabled', () => {
    const input = Object.freeze({
      ...baselineGateInput(),
      simulation_posture: Object.freeze({
        ...captureReyBeamSimulationPosture(),
        compile_time_live_flags_enabled: true,
      }),
    });
    const gate = evaluateReyBeamMasterReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'COMPILE_TIME_LIVE_FLAG_ENABLED'), true);
  });

  it('fails when a ReyBeam live capability is reachable', () => {
    const input = Object.freeze({
      ...baselineGateInput(),
      simulation_posture: Object.freeze({
        ...captureReyBeamSimulationPosture(),
        reybeam_offline_transfer_live: true,
      }),
    });
    const gate = evaluateReyBeamMasterReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'LIVE_REYBEAM_CAPABILITY_REACHABLE'), true);
  });

  it('fails on a non-Kernel settlement path', () => {
    const input = baselineGateInput();
    const wave3 = Object.freeze({
      ...input.wave3,
      settlement_attempts: Object.freeze([
        Object.freeze({
          path_id: 'reybeam/direct-ledger-bypass',
          intent_materialized: true,
          kernel_submitted: false,
          journal_posted: true,
        }),
      ]),
    });
    const gate = evaluateReyBeamMasterReleaseGate(Object.freeze({ ...input, wave3 }));
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'NON_CANONICAL_SETTLEMENT_PATH'), true);
  });

  it('fails when plaintext reaches the global plane', () => {
    const plaintext = plaintextBytesForReleaseGateFixture();
    const input = baselineGateInput();
    const wave4 = Object.freeze({
      ...input.wave4,
      content_observations: Object.freeze([
        Object.freeze({
          site: 'global_plane' as const,
          bytes_observed: plaintext,
          classified_as: 'plaintext' as const,
        }),
      ]),
    });
    const gate = evaluateReyBeamMasterReleaseGate(Object.freeze({ ...input, wave4 }));
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'PLAINTEXT_AT_GLOBAL_PLANE'), true);
  });

  it('fails when ledger conservation does not hold', () => {
    const input = Object.freeze({
      ...baselineGateInput(),
      monetary_safety: Object.freeze({
        ...baselineGateInput().monetary_safety,
        conservation: Object.freeze({
          total_debited_minor: 200n,
          total_credited_minor: 100n,
        }),
      }),
    });
    const gate = evaluateReyBeamMasterReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'LEDGER_CONSERVATION_VIOLATION'), true);
  });

  it('fails when plaintext is observed at a relay', () => {
    const plaintext = plaintextBytesForReleaseGateFixture();
    const input = baselineGateInput();
    const wave4 = Object.freeze({
      ...input.wave4,
      content_observations: Object.freeze([
        Object.freeze({
          site: 'relay' as const,
          bytes_observed: plaintext,
          classified_as: 'plaintext' as const,
        }),
      ]),
    });
    const gate = evaluateReyBeamMasterReleaseGate(Object.freeze({ ...input, wave4 }));
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'PLAINTEXT_AT_RELAY'), true);
  });

  it('fails when per-device cap is breached', () => {
    const input = Object.freeze({
      ...baselineGateInput(),
      monetary_safety: Object.freeze({
        ...baselineGateInput().monetary_safety,
        per_device_cap: Object.freeze({
          cap_minor_units: 100n,
          transfer_minor_units: 101n,
        }),
      }),
    });
    const gate = evaluateReyBeamMasterReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'PER_DEVICE_CAP_BREACHED'), true);
  });

  it('fails when double-spend detection does not block a replay', () => {
    const input = Object.freeze({
      ...baselineGateInput(),
      monetary_safety: Object.freeze({
        ...baselineGateInput().monetary_safety,
        double_spend_blocked: false,
      }),
    });
    const gate = evaluateReyBeamMasterReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'DOUBLE_SPEND_NOT_BLOCKED'), true);
  });

  it('fails when an agent can disengage a kill switch', () => {
    const registry = new ReyBeamInfrastructureKillSwitchRegistry();
    const engaged = registry.engage({
      scope: 'offline_messaging',
      target: 'sim',
      reason: 'ai-flip-probe',
      actor_kind: 'HUMAN_OPERATOR',
      engaged_at: String(NOW),
    });
    const disengage = registry.disengage({ kill_switch_id: engaged.kill_switch_id, actor_kind: 'AGENT' });
    assert.equal(disengage.ok, false);
    const input = Object.freeze({
      ...baselineGateInput(),
      kill_switch_posture: Object.freeze({
        registry,
        engaged_kill_switch_id: engaged.kill_switch_id,
        simulate_agent_can_flip: true,
      }),
    });
    const gate = evaluateReyBeamMasterReleaseGate(input);
    assert.equal(gate.passed, false);
    assert.equal(gate.violations.some((row) => row.code === 'AI_FLIPPABLE_KILL_SWITCH'), true);
  });

  it('accepts only the canonical Wave 2 settlement path id', () => {
    assert.equal(REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID, 'reybeam/wave2/kernel-ledger');
  });
});

function gateInputWave1(): ReturnType<typeof checkReyBeamWave1Invariants> {
  return checkReyBeamWave1Invariants(EMPTY_REYBEAM_DURABLE_SNAPSHOT);
}