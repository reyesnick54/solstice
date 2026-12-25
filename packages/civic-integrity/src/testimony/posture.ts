import { ENVIRONMENT } from '@solstice/config';

import { TESTIMONY_VAULT_ENABLED } from './flags.ts';

export type TestimonyOperationGateCode = 'CAPABILITY_DISABLED';

export type TestimonyOperationGate = Readonly<
  | { readonly allowed: true }
  | { readonly allowed: false; readonly code: TestimonyOperationGateCode }
>;

/**
 * Simulation-only testimony paths for Wave 10. Production enablement is blocked while
 * `TESTIMONY_VAULT_ENABLED` stays false and `skyrey-testimony-vault` remains LICENSE_REQUIRED.
 */
export function gateTestimonyVaultSimulationPath(): TestimonyOperationGate {
  if (ENVIRONMENT !== 'simulation' || TESTIMONY_VAULT_ENABLED !== false) {
    return { allowed: false, code: 'CAPABILITY_DISABLED' };
  }
  return { allowed: true };
}