/** Threshold Testimony Vault (Wave 10) — public surface; no plaintext testimony types. */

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
export { assertHoldWithinMax, effectiveRetentionDeadlineUtc, sealRetentionHold, type RetentionHoldV1 } from './holds.ts';
export {
  SKYREY_TESTIMONY_PARAMS_SIMULATION_V1,
  TESTIMONY_VAULT_SIMULATION_ENABLED,
  assertTestimonyVaultDisabledForProduction,
  type TestimonyRetentionParameterSet,
} from './params.ts';
export { combineRemainingShares, testimonyKeyRecoverable } from './recovery.ts';
export {
  baseRetentionExpiresUtc,
  testimonyRetentionExpiredAsOf,
  testimonyRetentionPolicyFromParams,
  type TestimonyRetentionPolicyV1,
} from './retention.ts';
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