/**
 * Civic measures and methodology board (P8.1). Publication remains off until counsel review.
 */

/** Not a LIVE_* flag — publication API stays disabled in testnet scaffolding. */
export const PUBLICATION_ENABLED = false as const;

export * from './anchor.ts';
export * from './board.ts';
export * from './domain.ts';
export { fixtureEvidenceWeightsPayload } from './fixtures.ts';
export {
  acceptCommitmentObservation,
  parseQuantityMinorFromAssertion,
  CIP_COMMITMENT_OBSERVATION_SCHEMA,
  type CommitmentObservationV1,
  type CommitmentObserved,
} from './observations.ts';
export {
  evidenceState,
  evidenceWeightsInForce,
  weightForEvidenceState,
  type LensEvidenceRules,
  type SourceRevisionSignal,
} from './evidence-weight.ts';
export { evaluateCommitment, type CommitmentEvidenceSummary, type EvaluatedObservation } from './evaluate.ts';
export { claimStatusAsOf } from './claim-status-read.ts';