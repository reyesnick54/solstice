export * from './identity.ts';
export * from './params.ts';
export * from './fixed.ts';
export * from './beacon.ts';
export * from './assignment.ts';
export * from './ballots.ts';
export * from './gold-tasks.ts';
export * from './bridging.ts';
export * from './track-record.ts';
export * from './trusted-core.ts';
export * from './collusion.ts';
export * from './collusion-review.ts';
export {
  decideGateBridgingOutcome,
  computeGateBridgedSignal,
  digestGateBridgingModel,
  type GateBridgingBallot,
  type GateBridgingResult,
  type GateBridgingOutcome,
} from './gate-bridging.ts';
export {
  stakeFromTrackRecord,
  cappedInfluence,
  S_EFF_CAP_Q32,
  applyGateCollusionCap,
  type VerifierTrackRecord,
  type BallotInfluenceInput,
} from './gate-influence.ts';
export {
  buildVerificationEpochRoot,
  digestCoordinationFlags,
  digestCoreMembership,
  digestFoldedModelReference,
  digestVerificationEpochComponent,
  gateDecisionRecordDigests,
  replayVerificationEpochRoot,
  trackRecordUpdateDigests,
  VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA,
  type VerificationEpochAnchorBundleV1,
} from './epoch-root.ts';
export type {
  BallotRevealState,
  CoordinationFlagRecordV1,
  GateChallengeState,
  GateSourceAdmission,
  GateSubjectContext,
  RevealedBallot,
  TrackRecordUpdateV1,
} from './types.ts';