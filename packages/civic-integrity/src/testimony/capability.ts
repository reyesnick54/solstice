import type { Result } from '@solstice/domain';
import { ok } from '@solstice/domain';
import { isLiveCapabilityActive } from '@solstice/config';

import type { TestimonyVaultContext } from './context.ts';
import { testimonyErr } from './errors.ts';
import type { TestimonyVaultError } from './errors.ts';
import { isTestimonySimulationFixtureCaller } from './fixture-caller.ts';
import { TESTIMONY_VAULT_CAPABILITY_ID } from './params.ts';
import { gateTestimonyVaultSimulationPath } from './posture.ts';

export type TestimonyVaultUsable = Readonly<{ readonly usable: true }>;

/** Human-readable activation checklist (no code path in Wave 10 satisfies these). */
export const TESTIMONY_VAULT_ACTIVATION_REQUIREMENTS = Object.freeze([
  'TESTIMONY_VAULT_ENABLED true (compile-time and runtime)',
  'skyrey-testimony-vault ACTIVE with licence reference in live-capabilities',
  'active custodian set of five independent organisations in at least three jurisdictions',
  'signed partner agreements recorded by digest',
  'cryptography audit record on file',
  'legalReviewState CONFIRMED_BY_COUNSEL',
] as const);

/**
 * One gate for every testimony entry point.
 * Returns ok only when the environment is SIMULATION and the caller is a simulation fixture.
 * Outside simulation it always returns CAPABILITY_DISABLED, because activation requires every
 * item in TESTIMONY_VAULT_ACTIVATION_REQUIREMENTS — nothing in Wave 10 sets any of them.
 */
export function assertTestimonyVaultUsable(ctx: TestimonyVaultContext): Result<TestimonyVaultUsable, TestimonyVaultError> {
  const compileTimePosture = gateTestimonyVaultSimulationPath();
  if (!compileTimePosture.allowed) {
    return testimonyErr(
      'CAPABILITY_DISABLED',
      'testimony vault is blocked by compile-time simulation posture (ENVIRONMENT / TESTIMONY_VAULT_ENABLED)',
    );
  }
  if (ctx.deploymentEnvironment !== 'SIMULATION') {
    return testimonyErr(
      'CAPABILITY_DISABLED',
      `testimony vault is simulation-only (environment=${ctx.deploymentEnvironment}); activation requires ${TESTIMONY_VAULT_ACTIVATION_REQUIREMENTS.join('; ')}`,
    );
  }
  if (!isTestimonySimulationFixtureCaller(ctx.caller)) {
    return testimonyErr('CAPABILITY_DISABLED', 'caller is not an authorized simulation fixture');
  }
  if (isLiveCapabilityActive(TESTIMONY_VAULT_CAPABILITY_ID, ctx.liveCapabilityEnv)) {
    return testimonyErr('CAPABILITY_DISABLED', 'skyrey-testimony-vault must not be active in Wave 10');
  }
  return ok(Object.freeze({ usable: true as const }));
}