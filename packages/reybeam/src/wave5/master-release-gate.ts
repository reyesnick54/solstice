import type { ReyBeamWave1InvariantResult } from '../durable/invariants.ts';
import { allReyBeamWave1InvariantsHeld } from '../durable/invariants.ts';
import {
  evaluateReyBeamWave4MessagingReleaseGate,
  type ReyBeamWave4MessagingReleaseGateInput,
  type ReyBeamWave4MessagingReleaseGateResult,
} from '../messaging/release-gate.ts';
import {
  evaluateReyBeamWave3ReleaseGate,
  type ReyBeamWave3ReleaseGateInput,
  type ReyBeamWave3ReleaseGateResult,
} from '../transport/release-gate.ts';
import {
  captureReyBeamSimulationPosture,
  simulationPosturePassesRelease,
  type ReyBeamSimulationPostureInput,
} from './simulation-posture.ts';
import {
  doubleSpendBlocked,
  ledgerConservationHolds,
  perDeviceCapHeld,
  type ReyBeamDoubleSpendProbe,
  type ReyBeamLedgerConservationCheck,
  type ReyBeamPerDeviceCapCheck,
} from './monetary-safety.ts';
import { ReyBeamInfrastructureKillSwitchRegistry } from './kill-switch.ts';

export const REYBEAM_WAVE5_MASTER_RELEASE_GATE_MARKER =
  'reybeam.wave5.master.release-gate/v1' as const;

export type ReyBeamMasterReleaseGateViolationCode =
  | 'WAVE1_INVARIANT_BREACH'
  | 'WAVE3_SUBGATE_FAILED'
  | 'WAVE4_SUBGATE_FAILED'
  | 'LIVE_REYBEAM_CAPABILITY_REACHABLE'
  | 'COMPILE_TIME_LIVE_FLAG_ENABLED'
  | 'REYBEAM_CAPABILITY_NOT_LICENSE_REQUIRED'
  | 'NON_SIMULATION_ENVIRONMENT'
  | 'NON_CANONICAL_SETTLEMENT_PATH'
  | 'PLAINTEXT_AT_RELAY'
  | 'PLAINTEXT_AT_GLOBAL_PLANE'
  | 'LIVE_DEPENDENCY_REACHABLE'
  | 'PER_DEVICE_CAP_BREACHED'
  | 'DOUBLE_SPEND_NOT_BLOCKED'
  | 'LEDGER_CONSERVATION_VIOLATION'
  | 'AI_FLIPPABLE_KILL_SWITCH';

export type ReyBeamMasterReleaseGateViolation = Readonly<{
  readonly code: ReyBeamMasterReleaseGateViolationCode;
  readonly detail: string;
}>;

export type ReyBeamMasterMonetarySafetyInput = Readonly<{
  readonly per_device_cap: ReyBeamPerDeviceCapCheck;
  readonly conservation: ReyBeamLedgerConservationCheck;
  readonly double_spend_probe?: ReyBeamDoubleSpendProbe;
  /** When set, overrides {@link double_spend_probe} (planted violations in release-gate tests). */
  readonly double_spend_blocked?: boolean;
}>;

export type ReyBeamMasterKillSwitchPostureInput = Readonly<{
  readonly registry: ReyBeamInfrastructureKillSwitchRegistry;
  readonly engaged_kill_switch_id: string;
  /** Planted violation hook for release-gate tests only. */
  readonly simulate_agent_can_flip?: boolean;
}>;

export type ReyBeamMasterReleaseGateInput = Readonly<{
  readonly wave1_invariants: readonly ReyBeamWave1InvariantResult[];
  readonly wave3: ReyBeamWave3ReleaseGateInput;
  readonly wave4: ReyBeamWave4MessagingReleaseGateInput;
  readonly simulation_posture?: ReyBeamSimulationPostureInput;
  readonly monetary_safety: ReyBeamMasterMonetarySafetyInput;
  readonly kill_switch_posture?: ReyBeamMasterKillSwitchPostureInput;
}>;

export type ReyBeamMasterReleaseGateResult = Readonly<{
  readonly marker: typeof REYBEAM_WAVE5_MASTER_RELEASE_GATE_MARKER;
  readonly passed: boolean;
  readonly violations: readonly ReyBeamMasterReleaseGateViolation[];
  readonly wave3: ReyBeamWave3ReleaseGateResult;
  readonly wave4: ReyBeamWave4MessagingReleaseGateResult;
}>;

function violation(
  code: ReyBeamMasterReleaseGateViolationCode,
  detail: string,
): ReyBeamMasterReleaseGateViolation {
  return Object.freeze({ code, detail });
}

function mapWave3Violation(
  code: ReyBeamWave3ReleaseGateResult['violations'][number]['code'],
  detail: string,
): ReyBeamMasterReleaseGateViolation {
  if (code === 'NON_CANONICAL_SETTLEMENT_PATH') {
    return violation('NON_CANONICAL_SETTLEMENT_PATH', detail);
  }
  if (code === 'LIVE_DEPENDENCY_REACHABLE') {
    return violation('LIVE_DEPENDENCY_REACHABLE', detail);
  }
  return violation('WAVE3_SUBGATE_FAILED', `${code}: ${detail}`);
}

function mapWave4Violation(
  code: ReyBeamWave4MessagingReleaseGateResult['violations'][number]['code'],
  detail: string,
): ReyBeamMasterReleaseGateViolation {
  if (code === 'NON_CANONICAL_SETTLEMENT_PATH') {
    return violation('NON_CANONICAL_SETTLEMENT_PATH', detail);
  }
  if (code === 'PLAINTEXT_AT_RELAY') {
    return violation('PLAINTEXT_AT_RELAY', detail);
  }
  if (code === 'PLAINTEXT_AT_GLOBAL_PLANE') {
    return violation('PLAINTEXT_AT_GLOBAL_PLANE', detail);
  }
  if (code === 'LIVE_PUSH_OR_NETWORK_REACHABLE') {
    return violation('LIVE_REYBEAM_CAPABILITY_REACHABLE', detail);
  }
  return violation('WAVE4_SUBGATE_FAILED', `${code}: ${detail}`);
}

export function evaluateReyBeamMasterReleaseGate(
  input: ReyBeamMasterReleaseGateInput,
): ReyBeamMasterReleaseGateResult {
  const violations: ReyBeamMasterReleaseGateViolation[] = [];
  const posture = input.simulation_posture ?? captureReyBeamSimulationPosture();

  const wave3 = evaluateReyBeamWave3ReleaseGate(input.wave3);
  const wave4 = evaluateReyBeamWave4MessagingReleaseGate(input.wave4);

  if (!allReyBeamWave1InvariantsHeld(input.wave1_invariants)) {
    const failed = input.wave1_invariants.filter((row) => !row.held);
    violations.push(
      violation(
        'WAVE1_INVARIANT_BREACH',
        failed.map((row) => row.detail ?? row.id).join('; '),
      ),
    );
  }

  for (const row of wave3.violations) {
    violations.push(mapWave3Violation(row.code, row.detail));
  }
  for (const row of wave4.violations) {
    violations.push(mapWave4Violation(row.code, row.detail));
  }

  if (posture.environment !== 'simulation') {
    violations.push(
      violation('NON_SIMULATION_ENVIRONMENT', `ENVIRONMENT is ${posture.environment}, expected simulation`),
    );
  }
  if (posture.compile_time_live_flags_enabled) {
    violations.push(
      violation('COMPILE_TIME_LIVE_FLAG_ENABLED', 'a compile-time LIVE_* flag is enabled in @solstice/config'),
    );
  }
  if (posture.reybeam_offline_transfer_live || posture.reybeam_offline_messaging_live) {
    violations.push(
      violation(
        'LIVE_REYBEAM_CAPABILITY_REACHABLE',
        'reybeam-offline-transfer or reybeam-offline-messaging must not be live-active in simulation release',
      ),
    );
  }
  if (
    posture.reybeam_transfer_registry_status !== 'LICENSE_REQUIRED' ||
    posture.reybeam_messaging_registry_status !== 'LICENSE_REQUIRED'
  ) {
    violations.push(
      violation(
        'REYBEAM_CAPABILITY_NOT_LICENSE_REQUIRED',
        'ReyBeam live capabilities must remain LICENSE_REQUIRED until licensed activation',
      ),
    );
  }
  if (!simulationPosturePassesRelease(posture) && violations.length === 0) {
    violations.push(
      violation('REYBEAM_CAPABILITY_NOT_LICENSE_REQUIRED', 'simulation posture bundle failed release checks'),
    );
  }

  if (!perDeviceCapHeld(input.monetary_safety.per_device_cap)) {
    violations.push(
      violation(
        'PER_DEVICE_CAP_BREACHED',
        `transfer ${input.monetary_safety.per_device_cap.transfer_minor_units.toString()} exceeds cap ${input.monetary_safety.per_device_cap.cap_minor_units.toString()}`,
      ),
    );
  }

  if (!ledgerConservationHolds(input.monetary_safety.conservation)) {
    violations.push(
      violation(
        'LEDGER_CONSERVATION_VIOLATION',
        `debited ${input.monetary_safety.conservation.total_debited_minor.toString()} != credited ${input.monetary_safety.conservation.total_credited_minor.toString()}`,
      ),
    );
  }

  const doubleSpendHeld =
    input.monetary_safety.double_spend_blocked ??
    (input.monetary_safety.double_spend_probe
      ? doubleSpendBlocked(input.monetary_safety.double_spend_probe)
      : true);
  if (!doubleSpendHeld) {
    violations.push(
      violation('DOUBLE_SPEND_NOT_BLOCKED', 'dedup store permitted a replay after spend tombstone'),
    );
  }

  if (input.kill_switch_posture) {
    const { registry, engaged_kill_switch_id, simulate_agent_can_flip } = input.kill_switch_posture;
    const agentCanFlip =
      simulate_agent_can_flip === true || registry.agentCanFlipKillSwitch(engaged_kill_switch_id);
    if (agentCanFlip) {
      violations.push(
        violation(
          'AI_FLIPPABLE_KILL_SWITCH',
          'agent actor must not be able to disengage an infrastructure kill switch',
        ),
      );
    }
  }

  return Object.freeze({
    marker: REYBEAM_WAVE5_MASTER_RELEASE_GATE_MARKER,
    passed: violations.length === 0,
    violations: Object.freeze(violations),
    wave3,
    wave4,
  });
}

export type ReyBeamFullStackGateBundleInput = Readonly<{
  readonly wave1_invariants: readonly ReyBeamWave1InvariantResult[];
  readonly wave3: ReyBeamWave3ReleaseGateInput;
  readonly wave4: ReyBeamWave4MessagingReleaseGateInput;
  readonly transfer_minor_units: bigint;
  readonly per_device_cap_minor_units: bigint;
  readonly ledger_debited_minor: bigint;
  readonly ledger_credited_minor: bigint;
  readonly double_spend_probe?: ReyBeamDoubleSpendProbe;
  readonly kill_switch_posture?: ReyBeamMasterKillSwitchPostureInput;
}>;

export function buildMasterReleaseGateInputFromFullStack(
  bundle: ReyBeamFullStackGateBundleInput,
): ReyBeamMasterReleaseGateInput {
  const monetary_safety: ReyBeamMasterMonetarySafetyInput = Object.freeze({
    per_device_cap: Object.freeze({
      cap_minor_units: bundle.per_device_cap_minor_units,
      transfer_minor_units: bundle.transfer_minor_units,
    }),
    conservation: Object.freeze({
      total_debited_minor: bundle.ledger_debited_minor,
      total_credited_minor: bundle.ledger_credited_minor,
    }),
    ...(bundle.double_spend_probe !== undefined
      ? { double_spend_probe: bundle.double_spend_probe }
      : {}),
  });
  const gate: ReyBeamMasterReleaseGateInput = Object.freeze({
    wave1_invariants: bundle.wave1_invariants,
    wave3: bundle.wave3,
    wave4: bundle.wave4,
    simulation_posture: captureReyBeamSimulationPosture(),
    monetary_safety,
    ...(bundle.kill_switch_posture !== undefined
      ? { kill_switch_posture: bundle.kill_switch_posture }
      : {}),
  });
  return gate;
}