/** Brand for simulation-only testimony reconstruction (tests and renewal verification). */

export const TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT = Symbol.for(
  '@solstice/civic-integrity/testimony-simulation-reconstruct',
);

export function assertTestimonySimulationPermit(permit: symbol): void {
  if (permit !== TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT) {
    throw new Error('testimony simulation reconstruct permit required');
  }
}