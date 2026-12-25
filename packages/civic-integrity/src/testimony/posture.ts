import { isLiveCapabilityActive, type LiveCapabilityEnv } from '@solstice/config';

import { SKYREY_LIVE_CAPABILITY_IDS } from '../policy/facts.ts';

/** Compile-time switch: testimony plane logic ships disabled until counsel + licence. */
export const TESTIMONY_VAULT_PLANE_ENABLED = false as const;

export function assertTestimonyVaultPlaneDisabled(): void {
  if (TESTIMONY_VAULT_PLANE_ENABLED) {
    throw new Error('CIP testimony vault plane must remain disabled in Wave 10 simulation');
  }
}

/** Fail closed if deployment env would activate the testimony vault capability. */
export function assertTestimonyVaultCapabilityInactive(env: LiveCapabilityEnv = {}): void {
  if (isLiveCapabilityActive(SKYREY_LIVE_CAPABILITY_IDS.testimonyVault, env)) {
    throw new Error('skyrey-testimony-vault must not be active in Wave 10');
  }
}

export function assertTestimonyVaultSimulationPosture(env: LiveCapabilityEnv = {}): void {
  assertTestimonyVaultPlaneDisabled();
  assertTestimonyVaultCapabilityInactive(env);
}