import { compareCodeUnit } from './fixed.ts';
import type { DetRng } from './det-rng.ts';
import type { SimClaimSpec, VerifierPseudonym } from './types.ts';

export function assignVerifiersToClaim(input: {
  readonly claim: SimClaimSpec;
  readonly verifierPool: readonly VerifierPseudonym[];
  readonly ballotsPerClaim: number;
  readonly rng: DetRng;
}): readonly VerifierPseudonym[] {
  const pool = [...input.verifierPool].sort(compareCodeUnit);
  const chosen: VerifierPseudonym[] = [];
  const used = new Set<string>();
  let guard = 0;
  while (chosen.length < input.ballotsPerClaim && guard < pool.length * 4) {
    guard += 1;
    const idx = Number(input.rng.below(BigInt(pool.length)));
    const pseudo = pool[idx]!;
    if (used.has(pseudo)) {
      continue;
    }
    used.add(pseudo);
    chosen.push(pseudo);
  }
  return Object.freeze(chosen.sort(compareCodeUnit));
}