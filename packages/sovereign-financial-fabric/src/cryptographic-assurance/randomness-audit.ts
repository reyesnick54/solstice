import { secureRandomBytes, secureRandomHex } from '@solstice/security';

export type RandomnessSourceRow = {
  readonly subsystem: string;
  readonly source: string;
  readonly csprng: boolean;
  readonly insecureFallback: boolean;
};

export const RANDOMNESS_SOURCE_INVENTORY: readonly RandomnessSourceRow[] = Object.freeze([
  {
    subsystem: 'packages/security',
    source: 'node:crypto randomBytes',
    csprng: true,
    insecureFallback: false,
  },
  {
    subsystem: 'packages/sovereign-financial-fabric/nexus/verified-economic-receipt',
    source: 'node:crypto randomBytes for hiding salts',
    csprng: true,
    insecureFallback: false,
  },
  {
    subsystem: 'packages/security/simulation-key-seed',
    source: 'deterministic fixture seed only in tests',
    csprng: false,
    insecureFallback: false,
  },
]);

export function probeRuntimeRandomness(): { readonly hexLength: number; readonly distinct: boolean } {
  const a = secureRandomHex(16);
  const b = secureRandomHex(16);
  const bytes = secureRandomBytes(32);
  return Object.freeze({
    hexLength: a.length,
    distinct: a !== b && bytes.length === 32,
  });
}

export function randomnessAuditPasses(): boolean {
  if (!RANDOMNESS_SOURCE_INVENTORY.every((row) => !row.insecureFallback)) {
    return false;
  }
  const probe = probeRuntimeRandomness();
  return probe.hexLength === 32 && probe.distinct;
}