/**
 * Per-subsystem capability activation gates for SFF3.
 * Orthogonal to ENVIRONMENT / LIVE_* flags — all gates default to simulation.
 */

export const SFF3_ACTIVATION_GATE_ORDER = [
  'SIMULATION',
  'SANDBOX_INTEGRATION',
  'PROVIDER_CERTIFIED',
  'PRODUCTION_AUTHORIZED',
  'PRODUCTION_ACTIVE',
] as const;

export type Sff3ActivationGate = (typeof SFF3_ACTIVATION_GATE_ORDER)[number];

export type Sff3SubsystemGateMatrix = Readonly<Record<Sff3ActivationGate, boolean>>;

export const SFF3_SUBSYSTEM_GATES = Object.freeze({
  ATLAS: Object.freeze({
    SIMULATION: true,
    SANDBOX_INTEGRATION: false,
    PROVIDER_CERTIFIED: false,
    PRODUCTION_AUTHORIZED: false,
    PRODUCTION_ACTIVE: false,
  }) satisfies Sff3SubsystemGateMatrix,
  PRISM: Object.freeze({
    SIMULATION: true,
    SANDBOX_INTEGRATION: false,
    PROVIDER_CERTIFIED: false,
    PRODUCTION_AUTHORIZED: false,
    PRODUCTION_ACTIVE: false,
  }) satisfies Sff3SubsystemGateMatrix,
  NEXUS: Object.freeze({
    SIMULATION: true,
    SANDBOX_INTEGRATION: false,
    PROVIDER_CERTIFIED: false,
    PRODUCTION_AUTHORIZED: false,
    PRODUCTION_ACTIVE: false,
  }) satisfies Sff3SubsystemGateMatrix,
});

export function sff3GateAllows(
  subsystem: keyof typeof SFF3_SUBSYSTEM_GATES,
  gate: Sff3ActivationGate,
): boolean {
  return SFF3_SUBSYSTEM_GATES[subsystem][gate] === true;
}

/** Production-active is never true on this tree. */
export function sff3ProductionActive(): false {
  return false;
}