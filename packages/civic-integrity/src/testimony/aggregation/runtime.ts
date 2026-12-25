/**
 * Simulation aggregation runtime (P10.6) — quorum structure for compulsion proofs.
 */

import { TESTIMONY_SHARE_THRESHOLD } from '../constants.ts';
import type { SimulationCustodianV1 } from '../simulation-custodians.ts';
import type { TestimonyCustodianShare } from '../shares.ts';
import { recoverTestimonyDataKeyFromShares } from './quorum-decrypt.ts';

export function sunReyOperatorShareCount(directory: readonly SimulationCustodianV1[]): number {
  return directory.filter((m) => m.operatorKind === 'SUNREY').length;
}

export function sharesAvailableToCompelledJurisdiction(input: Readonly<{
  readonly directory: readonly SimulationCustodianV1[];
  readonly shares: readonly TestimonyCustodianShare[];
  readonly jurisdiction: string;
}>): readonly TestimonyCustodianShare[] {
  const ids = new Set(
    input.directory.filter((m) => m.jurisdiction === input.jurisdiction).map((m) => m.custodianId),
  );
  return Object.freeze(input.shares.filter((s) => ids.has(s.custodianId)));
}

export function compelledReconstructionPossible(shares: readonly TestimonyCustodianShare[]): boolean {
  return recoverTestimonyDataKeyFromShares(shares).ok;
}

export function operatorCompulsionCannotReconstructDataKey(input: Readonly<{
  readonly directory: readonly SimulationCustodianV1[];
  readonly shares: readonly TestimonyCustodianShare[];
}>): boolean {
  if (sunReyOperatorShareCount(input.directory) > 1) {
    return false;
  }
  const sunreyIds = new Set(
    input.directory.filter((m) => m.operatorKind === 'SUNREY').map((m) => m.custodianId),
  );
  const operatorShares = input.shares.filter((s) => sunreyIds.has(s.custodianId));
  return operatorShares.length > 0 && !compelledReconstructionPossible(operatorShares);
}

export function jurisdictionCompulsionBelowThreshold(input: Readonly<{
  readonly directory: readonly SimulationCustodianV1[];
  readonly shares: readonly TestimonyCustodianShare[];
  readonly jurisdiction: string;
}>): boolean {
  const local = sharesAvailableToCompelledJurisdiction(input);
  return local.length > 0 && local.length < TESTIMONY_SHARE_THRESHOLD;
}
