/** Threshold Testimony Vault (Wave 10) — public surface; no plaintext testimony types. */

export {
<<<<<<< HEAD
  TESTIMONY_VAULT_ENABLED,
  TESTIMONY_VAULT_PUBLICATION_ENABLED,
  TESTIMONY_VAULT_SIMULATION_ONLY,
  assertTestimonyVaultDisabledForWave10,
} from './flags.ts';
export { gateTestimonyVaultSimulationPath, type TestimonyOperationGate } from './posture.ts';
export {
  TESTIMONY_PROHIBITED_FIELDS,
  isTestimonyProhibitedField,
  type TestimonyProhibitedField,
} from './prohibited-fields.ts';
export { productionRandomBytesPort, type RandomBytesPort } from './random-bytes.ts';
=======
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
>>>>>>> 13334fe49 (P10.8: testimony retention, withdrawal, and crypto-shredding deletion)
export {
  TESTIMONY_PARTNER_ENVELOPE_SCHEMA,
  sealTestimonyAtPartner,
  openTestimonyPlaintextAtPartner,
  type TestimonyCiphertextRecordV1,
  type TestimonyIntakeBundleV1,
  type TestimonyPartnerEnvelopeV1,
} from './envelope.ts';
export {
  TESTIMONY_VAULT_PUBLICATION_ENABLED,
  TESTIMONY_VAULT_SIMULATION_ONLY,
  assertTestimonyVaultDisabledForWave10,
} from './flags.ts';
export { assertHoldWithinMax, effectiveRetentionDeadlineUtc, sealRetentionHold, type RetentionHoldV1 } from './holds.ts';
export { sealTestimonyHybridShare, openTestimonyHybridShare } from './hybrid-seal.ts';
export {
  TESTIMONY_INTAKE_ANCHOR_SCHEMA,
  testimonyIntakeEvidenceAnchorPayload,
} from './intake-anchor.ts';
export {
  createInMemoryTestimonyIntakeLog,
  submitTestimonyIntake,
  type TestimonyIntakeLog,
  type TestimonyIntakeOutcome,
  type TestimonyIntakeRecordV1,
} from './intake.ts';
export { isWave10SimulationPartnerId, WAVE10_SIMULATION_PARTNER_IDS } from './partners.ts';
export {
  SKYREY_TESTIMONY_PARAMS_SIMULATION_V1,
  type TestimonyRetentionParameterSet,
} from './params.ts';
export {
  TESTIMONY_PUBLIC_ARTIFACT_SCHEMA,
  validateTestimonyPublicAnchor,
  type TestimonyPublicAnchorV1,
} from './public-artifact.ts';
export { combineRemainingShares, testimonyKeyRecoverable } from './recovery.ts';
export {
  baseRetentionExpiresUtc,
  testimonyRetentionExpiredAsOf,
  testimonyRetentionPolicyFromParams,
  type TestimonyRetentionPolicyV1,
} from './retention.ts';
export { scheduleTestimonyDeletions, type ScheduledTestimonyRecordV1, type TestimonyDeletionSchedule } from './scheduler.ts';
export {
  buildSimulationCustodianDirectory,
  SIMULATION_CUSTODIAN_SET_ID,
  type SimulationCustodianV1,
} from './simulation-custodians.ts';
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
  encodeTestimonyEncryptionAad,
  encodeTestimonyKeyBindingContext,
  encodeTestimonyShareHybridAad,
} from './wire.ts';