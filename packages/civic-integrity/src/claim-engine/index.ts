export { proposeCivicClaim, type CivicClaimProposal } from './propose.ts';
export {
  recordAbstention,
  recordSubjectRebuttal,
  submitForVerification,
} from './intake.ts';
export { abstainFromProposal } from './abstain.ts';
export { routeEngineUnresolvedToReview, type EngineUnresolvedReason } from './route.ts';
export * from './review/index.ts';
export { ClaimEngine, type ClaimEngineDeps, type ClaimEngineIntakeOutcome } from './engine.ts';
export { runWave5ClaimPipeline, type Wave5ClaimPipelineResult } from './pipeline.ts';
export { CIP_FIXTURE_MODEL_RELEASE_ID, runFixtureModelScenario } from './fixture-model.ts';
export {
  buildCalibrationRegistry,
  buildFixtureCalibrationRegistry,
  CIP_FIXTURE_CALIBRATION_SET_ID,
  CIP_FIXTURE_TAU_Q32,
  FIXTURE_SCORED_CALIBRATION_PORT,
  q32Ratio,
  type CipScoredCalibrationRow,
  type CipScoredCalibrationSet,
  type CipScoredCalibrationSetPort,
} from './calibration.ts';
export {
  buildAbstentionThresholds,
  buildCalibrationTable,
  calibrateQ32,
  CipCalibrationRegistry,
  CIP_Q32_ONE,
  digestCalibrationPoints,
  fitIsotonicQ32,
  type CipAbstentionThresholdsV1,
  type CipCalibrationOutcome,
  type CipCalibrationPoint,
  type CipCalibrationStep,
  type CipCalibrationTableV1,
} from './isotonic.ts';
export {
  checkSpanEntailment,
  CIP_FIGURE_NORMALIZER_VERSION,
  CIP_SPAN_ENTAILMENT_REASON_CODES,
  extractNormalizedFigures,
  normalizeDigits,
  type CipEntailmentCitation,
  type CipSpanEntailmentInput,
  type CipSpanEntailmentReasonCode,
  type CipSpanEntailmentResult,
  type CipSpanEvidencePort,
} from './span-entailment.ts';
export { createAnchoredSnapshotEvidencePort, NO_ANCHORED_EVIDENCE } from './evidence-port.ts';
export { CipModelKillSwitch, type CipModelControlRecord } from './model-controls.ts';
export {
  digestChallengeBond,
  CIP_MIN_CHALLENGE_BOND_MINOR,
  fileThirdPartyChallenge,
  type CivicChallengeBondV1,
  type FileChallengeInput,
} from './challenge.ts';
export type { CipClaimKind } from './taxonomy.ts';
export * from './measurement/index.ts';
export {
  intakeProposedClaim,
  type DueProcessRefusal,
  type DueProcessRefusalCode,
  type IntakeProposalInput,
} from './propose-intake.ts';
export {
  fileInstitutionalRebuttal,
  sealRebuttalAnchor,
  type CivicRebuttalDraftV1,
  type FileRebuttalInput,
  type RebuttalFiledEventPayload,
} from './rebuttal.ts';
export {
  type CivicClaimContext,
  type CivicClaimDossier,
  type CivicRebuttalRecord,
  type CivicThirdPartyChallengeRecord,
} from './claim-context.ts';
export {
  CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS,
  type CivicThirdPartyChallengeBondMinorUnits,
} from './params.ts';
export type {
  ChallengeBondLockProof,
  ChallengeBondPort,
  InstitutionalAuthPort,
  InstitutionalAuthProof,
  SubjectNotificationPort,
  SubjectProposalNotice,
} from './ports.ts';
export { presentClaimDossier } from './dossier.ts';
export { digestRebuttalBody } from './rebuttal-body.ts';
export { claimProposalBatchLeafDigest } from '../codec/hash.ts';
export { civicEvidenceBatchInclusionProof } from '../evidence/merkle.ts';
export { digestClaimEngineBinding, WAVE5_FIXTURE_BINDING_VERSIONS } from './bindings.ts';
export * from './batch.ts';
export * from './records.ts';
export * from './replay.ts';
export { verifyClaimEngineRecordInclusion } from './verify.ts';
export {
  runClaimEngineFixturePipeline,
  WAVE5_CLAIM_ENGINE_BATCH_SEED,
  type ClaimEnginePipelineResult,
} from './batch-fixture-pipeline.ts';