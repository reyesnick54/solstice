/**
 * Custodian-quorum aggregation (P10.6) — sole consumer of testimony plaintext types.
 */

export type { TestimonyPlaintext } from '../plaintext.ts';
export { isTestimonyPlaintext, testimonyPlaintext } from '../plaintext.ts';
export {
  quorumDecryptTestimonyEnvelope,
  recoverTestimonyDataKeyFromShares,
  verifyTestimonyShareCommitments,
  wrapTestimonyPlaintextForAggregation,
  type QuorumDecryptOutcome,
  type TestimonyShareWithCommitmentV1,
} from './quorum-decrypt.ts';
export {
  compelledReconstructionPossible,
  jurisdictionCompulsionBelowThreshold,
  operatorCompulsionCannotReconstructDataKey,
  sharesAvailableToCompelledJurisdiction,
  sunReyOperatorShareCount,
} from './runtime.ts';
