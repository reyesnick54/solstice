/**
 * Simulation-only full data-key reconstruction. Production paths never call this.
 */

import {
  assertTestimonySimulationPermit,
  TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT,
} from './simulation-permit.ts';
import { combineTestimonySharesForVerification, type TestimonyCustodianShare } from './shares.ts';
import { verifyTestimonyDataKeyCommitment } from './key-commitment.ts';

export { TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT };

export function simulationReconstructTestimonyDataKey(input: {
  readonly permit: symbol;
  readonly shares: readonly TestimonyCustodianShare[];
  readonly expectedCommitmentDigest: string;
}): Uint8Array {
  assertTestimonySimulationPermit(input.permit);
  const dataKey = combineTestimonySharesForVerification({ shares: input.shares });
  if (!verifyTestimonyDataKeyCommitment(dataKey, input.expectedCommitmentDigest)) {
    throw new Error('reconstructed data key does not match commitment');
  }
  return dataKey;
}