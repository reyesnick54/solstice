import type { WithoutI1ForbiddenFieldNames } from './i1-type-guard.ts';

/** Per-verifier settled work units (already aggregated at the development settlement gate). */
export type SettledVerifierWork = WithoutI1ForbiddenFieldNames<{
  readonly verifierPseudonym: string;
  /** Integer minor units of verification work (W_e components). */
  readonly workMinor: bigint;
}>;

export type SettledClaimWork = WithoutI1ForbiddenFieldNames<{
  readonly claimId: string;
  readonly verifiers: readonly SettledVerifierWork[];
}>;

/**
 * Gate settlement input for WISE emission (epoch e). Carries only work aggregates and digests.
 * CIP I1: no civic scores, measures, lens outputs, ranks, gaps, or indices.
 */
export type SettledWork = WithoutI1ForbiddenFieldNames<{
  readonly epochId: string;
  /** 32-byte settlement root digest (hex or bytes); binds settled work at the gate. */
  readonly settlementRootDigest: Uint8Array;
  readonly claims: readonly SettledClaimWork[];
}>;

export function totalSettledWorkMinor(settled: SettledWork): bigint {
  let sum = 0n;
  for (const claim of settled.claims) {
    for (const row of claim.verifiers) {
      if (row.workMinor > 0n) {
        sum += row.workMinor;
      }
    }
  }
  return sum;
}