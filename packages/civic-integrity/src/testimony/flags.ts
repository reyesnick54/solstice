/** Wave 10 testimony vault — simulation only; capability stays LICENSE_REQUIRED. */

export const TESTIMONY_VAULT_SIMULATION_ONLY = true as const;

/** Must remain false for all Wave 10 prompts; enablement is a separate counsel-gated rollout. */
export const TESTIMONY_VAULT_PUBLICATION_ENABLED = false as const;

/** Intake gate flag (Wave 10 prompts); must stay false while rehearsal runs switched off. */
export const TESTIMONY_VAULT_ENABLED = false as const;

export function assertTestimonyVaultDisabledForWave10(): void {
  if (TESTIMONY_VAULT_PUBLICATION_ENABLED) {
    throw new Error('testimony vault publication is disabled in Wave 10');
  }
  if (!TESTIMONY_VAULT_SIMULATION_ONLY) {
    throw new Error('testimony vault must run in simulation-only mode in Wave 10');
  }
}