import type { DetRng } from './det-rng.ts';
import type { SimulationCredentialIssuerMode, VerifierPseudonym } from './types.ts';

export const SIMULATION_ISSUER_LINKABLE: SimulationCredentialIssuerMode =
  'SIMULATION_ISSUER_LINKABLE';

export type SimulationCredentialIssueInput = {
  readonly issuerId: string;
  readonly mode: SimulationCredentialIssuerMode;
  readonly rng: DetRng;
};

/** Wave 6 simulated issuer — linkable only inside the settlement path (Wave 7 replaces with blind vouchers). */
export function issueSimulationVerifierPseudonym(input: SimulationCredentialIssueInput): VerifierPseudonym {
  if (input.mode !== SIMULATION_ISSUER_LINKABLE) {
    throw new TypeError('only SIMULATION_ISSUER_LINKABLE is supported in Wave 6');
  }
  const index = input.rng.below(1_000_000n);
  return `ver.sim.${input.issuerId}.${index.toString(10).padStart(6, '0')}`;
}