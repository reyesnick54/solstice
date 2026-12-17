import type { UtcInstant } from '@solstice/domain';

import {
  ReyBeamKillSwitchRegistry,
  type ReyBeamKillSwitchFlipInput,
  type ReyBeamKillSwitchFlipOutcome,
  type ReyBeamKillSwitchRecord,
  type ReyBeamOpsEvidencePort,
} from '@solstice/reybeam';

/**
 * Infrastructure-owned kill-switch control plane. Lives outside the agent runtime;
 * agent runtimes must not receive this type on their port surfaces.
 */
export class ReyBeamKillSwitchControlPlane {
  private readonly registry: ReyBeamKillSwitchRegistry;

  constructor(evidence: ReyBeamOpsEvidencePort) {
    this.registry = new ReyBeamKillSwitchRegistry(evidence);
  }

  flip(input: ReyBeamKillSwitchFlipInput): ReyBeamKillSwitchFlipOutcome {
    return this.registry.flipKillSwitch(input);
  }

  readState(): readonly ReyBeamKillSwitchRecord[] {
    return this.registry.snapshot();
  }

  auditTrail() {
    return this.registry.auditTrail();
  }
}

export function engageCapabilityKillSwitch(
  control: ReyBeamKillSwitchControlPlane,
  input: Readonly<{
    readonly scope: ReyBeamKillSwitchFlipInput['scope'];
    readonly targetRef?: string;
    readonly reason: string;
    readonly actorKind: ReyBeamKillSwitchFlipInput['actorKind'];
    readonly observedAt: UtcInstant;
  }>,
): ReyBeamKillSwitchFlipOutcome {
  const flip: ReyBeamKillSwitchFlipInput = Object.freeze({
    scope: input.scope,
    engaged: true,
    reason: input.reason,
    actorKind: input.actorKind,
    observedAt: input.observedAt,
    ...(input.targetRef !== undefined ? { targetRef: input.targetRef } : {}),
  });
  return control.flip(flip);
}