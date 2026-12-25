export {
  TESTIMONY_VAULT_ACTIVATION_REQUIREMENTS,
  assertTestimonyVaultUsable,
  type TestimonyVaultUsable,
} from './capability.ts';
export {
  TESTIMONY_AUDIT_SCHEMA,
  appendTestimonyAuditEvent,
  listTestimonyAuditTrail,
  verifyTestimonyAuditChain,
  type TestimonyAuditEventKind,
  type TestimonyAuditEventV1,
} from './audit-trail.ts';
export type { TestimonyVaultContext, TestimonyVaultCaller } from './context.ts';
export type { TestimonyDeploymentEnvironment } from './environment.ts';
export { TESTIMONY_DEPLOYMENT_ENVIRONMENTS } from './environment.ts';
export {
  markTestimonySimulationFixtureCaller,
  isTestimonySimulationFixtureCaller,
} from './fixture-caller.ts';
export {
  TESTIMONY_VAULT_CAPABILITY_ID,
  TESTIMONY_SHAMIR_THRESHOLD,
  TESTIMONY_SHAMIR_SHARE_COUNT,
  TESTIMONY_LEGAL_REVIEW_STATE,
} from './params.ts';
export {
  TESTIMONY_VAULT_ENABLED,
  TESTIMONY_VAULT_PUBLICATION_ENABLED,
  TESTIMONY_VAULT_SIMULATION_ONLY,
  assertTestimonyVaultDisabledForWave10,
} from './flags.ts';
export { gateTestimonyVaultSimulationPath, type TestimonyOperationGate } from './posture.ts';
export {
  TESTIMONY_PROHIBITED_FIELDS,
  TESTIMONY_PROHIBITED_FIELD_NAMES,
  assertNoTestimonyProhibitedFields,
  isTestimonyProhibitedField,
  type TestimonyProhibitedField,
  type TestimonyProhibitedFieldName,
} from './prohibited-fields.ts';
export type { TestimonyVaultPorts } from './ports.ts';
export { createInMemoryTestimonyPorts, type InMemoryTestimonyPorts } from './in-memory-ports.ts';
export {
  activateTestimonyCustodianSet,
  aggregateTestimonyReleases,
  anchorTestimonyCommitment,
  exportTestimonyPartnerBundle,
  intakeSealedTestimony,
  placeTestimonyHold,
  registerTestimonyPartner,
  releaseTestimonyAggregate,
  requestTestimonyDecryption,
  rotateTestimonyShares,
  runTestimonyCeremony,
  runTestimonyRetention,
  testimonyAuditSortKey,
  withdrawTestimonyPartner,
} from './operations.ts';
export type {
  TestimonyCustodianSetRecord,
  TestimonyMonthBucket,
  TestimonyPartnerRegistration,
  TestimonyPublicCommitment,
} from './types-public.ts';
export {
  markTestimonyDeterministicRandomPort,
  isTestimonyDeterministicRandomPort,
  PRODUCTION_RANDOM_BYTES_PORT,
  type RandomBytesPort,
} from './random-port.ts';
export { productionRandomBytesPort } from './random-bytes.ts';
export type { TestimonyVaultError, TestimonyVaultErrorCode } from './errors.ts';
export {
  countEligibleTestimoniesForCell,
  isTestimonyExcludedFromAggregationRun,
} from './aggregation-eligibility.ts';
export { tryCompleteTestimonyDeletion } from './deletion.ts';
export {
  countDestructionAttestationsFor,
  sealShareDestructionAttestation,
  testimonyDeletionThresholdMet,
  type ShareDestructionAttestationV1,
} from './destruction.ts';
export { releaseTestimonyAggregateCount, type TestimonyDpAggregateReleaseV1 } from './dp-aggregate-release.ts';
export {
  TESTIMONY_PARTNER_ENVELOPE_SCHEMA,
  sealTestimonyAtPartner,
  openTestimonyPlaintextAtPartner,
  type TestimonyCiphertextRecordV1,
  type TestimonyIntakeBundleV1,
  type TestimonyPartnerEnvelopeV1,
} from './envelope.ts';
export { assertHoldWithinMax, effectiveRetentionDeadlineUtc, sealRetentionHold, type RetentionHoldV1 } from './holds.ts';
export {
  TESTIMONY_PUBLIC_ARTIFACT_SCHEMA,
  validateTestimonyPublicAnchor,
  type TestimonyPublicAnchorV1,
} from './public-artifact.ts';
export { sealTestimonyHybridShare, openTestimonyHybridShare } from './hybrid-seal.ts';
export {
  SKYREY_TESTIMONY_PARAMS_SIMULATION_V1,
  type TestimonyRetentionParameterSet,
} from './params.ts';
export { combineRemainingShares, testimonyKeyRecoverable } from './recovery.ts';
export {
  baseRetentionExpiresUtc,
  testimonyRetentionExpiredAsOf,
  testimonyRetentionPolicyFromParams,
  type TestimonyRetentionPolicyV1,
} from './retention-policy.ts';
export {
  buildSimulationCustodianDirectory,
  buildSimulationCustodianSetV1,
  SIMULATION_CUSTODIAN_SET_ID,
  type SimulationCustodianV1,
} from './simulation-custodians.ts';
export { scheduleTestimonyDeletions, type ScheduledTestimonyRecordV1, type TestimonyDeletionSchedule } from './scheduler.ts';
export { InMemorySealedPackageStore, type SealedPackageStore, type SealedTestimonyPackageV1 } from './store.ts';
export { civicTestimonyTombstoneAnchorPurpose, sealTestimonyTombstone } from './tombstone.ts';
export type { TestimonyCommitmentPublicV1, TestimonyMonthBucket, TestimonyTombstoneReason, TestimonyTombstoneV1 } from './types.ts';
export {
  signWithdrawalRequest,
  verifyWithdrawalRequest,
  type PartnerHmacRegistry,
  type WithdrawalRequestV1,
} from './withdrawal.ts';
export {
  CUSTODIAN_SET_SCHEMA,
  custodianSetAnchorPurpose,
  custodianSetDigest,
  custodianSetEvidenceAnchorMetadata,
  validateCustodianSet,
  type CustodianSetV1,
} from './custodian-sets.ts';
export {
  KEY_CUSTODY_SCHEME_SHAMIR_3_OF_5,
  applyShamirCustodyToIntake,
  openCustodianShare,
  reconstructDataKeyFromShares,
  reconstructWithShareDiagnosis,
  verifyCustodianShareOnReceipt,
  type TestimonyCustodiedEnvelopeV1,
} from './custody.ts';
export {
  encodeTestimonyEncryptionAad,
  encodeTestimonyKeyBindingContext,
  encodeTestimonyShareHybridAad,
} from './wire.ts';
export {
  createInMemoryTestimonyIntakeLog,
  submitTestimonyIntake,
  type TestimonyIntakeLog,
  type TestimonyIntakeOutcome,
  type TestimonyIntakeRecordV1,
} from './intake.ts';
export {
  TESTIMONY_INTAKE_ANCHOR_SCHEMA,
  testimonyIntakeEvidenceAnchorPayload,
} from './intake-anchor.ts';
export { isWave10SimulationPartnerId, WAVE10_SIMULATION_PARTNER_IDS } from './partners.ts';
export {
  TESTIMONY_AGGREGATION_QUERY_SCHEMA,
  type TestimonyAggregationQueryV1,
} from './aggregation/queries.ts';
export {
  TESTIMONY_BOARD_METHOD_DIGEST_PREFIX,
  buildTestimonyAggregationRequest,
  type TestimonyAggregationRequest,
} from './aggregation/request.ts';
export {
  evaluateTestimonyCustodianPolicy,
  type TestimonyCustodianPolicyEvaluation,
} from './aggregation/custodian-policy.ts';
export {
  runTestimonyAggregation,
  type AggregateCountVector,
  type TestimonyAggregationResult,
} from './aggregation/runtime.ts';
export {
  TESTIMONY_CUSTODIAN_SET_SCHEMA,
  defineTestimonyCustodianSet,
  type TestimonyCustodianMember,
  type TestimonyCustodianSet,
} from './custody/custodian-set.ts';
export { encodeTestimonyCellPayload, parseTestimonyCellPayload } from './plaintext/cell-payload.ts';
export { simulationSealTestimonyRecord, type SimulationTestimonyOpenRecord } from './simulation/records.ts';
export {
  TESTIMONY_AGGREGATE_RELEASE_SCHEMA,
  buildTestimonyDpRelease,
  validateTestimonyAggregateRelease,
  type TestimonyAggregateReleaseV1,
} from './release/index.ts';
export {
  TESTIMONY_LOG_ENTRY_KINDS,
  digestTestimonyLogEntry,
  encodeTestimonyLogEntry,
  entryReferencesPartner,
  testimonyLogEntryForEvidenceVault,
  type TestimonyLogEntry,
  type TestimonyLogEntryKind,
} from './log-entry.ts';
export {
  TestimonyTransparencyLog,
  testimonyLogConsistencyPath,
  testimonyLogInclusionPath,
  testimonyLogLeafHash,
  testimonyLogMerkleRoot,
  testimonyLogNodeHash,
  verifyTestimonyLogConsistencyProof,
  verifyTestimonyLogInclusionProof,
  verifyTestimonyLogProofBundle,
  type TestimonyLogInclusionProof,
} from './transparency-log.ts';
export {
  TESTIMONY_LOG_MIN_CUSTODIAN_COSIGNATURES,
  testimonyLogHeadAnchorPurpose,
  testimonyLogHeadDigest,
  testimonyLogHeadSigningPayload,
  testimonyHeadHmacVerifier,
  verifyTestimonyLogCosignedHead,
  type TestimonyCustodianCosignature,
  type TestimonyLogCosignedHead,
  type TestimonyLogTreeHead,
} from './tree-head.ts';
export {
  auditCustodianDecryptRequest,
  type CustodianAuditDecision,
  type CustodianDecryptAuditRequest,
} from './custodian-policy.ts';
export {
  buildPartnerAuditExport,
  signPartnerAuditExport,
  verifyPartnerAuditExportOffline,
  type PartnerAuditExport,
} from './partner-audit.ts';
export {
  recordRetentionAction,
  testimonyDestructionAttested,
  testimonyPackageHeld,
  testimonyPackageWithdrawn,
} from './retention.ts';
export {
  combineTestimonySharesForVerification,
  splitTestimonyDataKey,
  type TestimonyCustodianShare,
} from './shares.ts';
export { testimonyShareCommitmentDigest } from './share-commitment.ts';
export {
  compelledReconstructionPossible,
  jurisdictionCompulsionBelowThreshold,
  operatorCompulsionCannotReconstructDataKey,
  quorumDecryptTestimonyEnvelope,
  recoverTestimonyDataKeyFromShares,
  verifyTestimonyShareCommitments,
  isTestimonyPlaintext,
  type TestimonyPlaintext,
} from './aggregation/index.ts';
