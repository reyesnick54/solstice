import type { CivicEventTypeName } from './common.ts';

/** Canonical schemaRef for each CIP durable event (version 1). */
export const CIVIC_EVENT_SCHEMA_REFS: { readonly [K in CivicEventTypeName]: string } = {
  CivicSourceAdmitted: 'sunrey.civic_integrity.civic_source_admitted/1',
  CivicSourceSuspended: 'sunrey.civic_integrity.civic_source_suspended/1',
  EvidenceSnapshotRecorded: 'sunrey.civic_integrity.evidence_snapshot_recorded/1',
  SourceRevisionDetected: 'sunrey.civic_integrity.source_revision_detected/1',
  SourceAbsenceAttested: 'sunrey.civic_integrity.source_absence_attested/1',
  CommitmentRegistered: 'sunrey.civic_integrity.commitment_registered/1',
  ClaimProposed: 'sunrey.civic_integrity.claim_proposed/1',
  ClaimAbstained: 'sunrey.civic_integrity.claim_abstained/1',
  ClaimAssigned: 'sunrey.civic_integrity.claim_assigned/1',
  BallotCommitted: 'sunrey.civic_integrity.ballot_committed/1',
  BallotRevealed: 'sunrey.civic_integrity.ballot_revealed/1',
  VerificationEpochSettled: 'sunrey.civic_integrity.verification_epoch_settled/1',
  ClaimStatusChanged: 'sunrey.civic_integrity.claim_status_changed/1',
  RebuttalFiled: 'sunrey.civic_integrity.rebuttal_filed/1',
  ChallengeResolved: 'sunrey.civic_integrity.challenge_resolved/1',
  VerifierLevelChanged: 'sunrey.civic_integrity.verifier_level_changed/1',
  LensVersionPublished: 'sunrey.civic_integrity.lens_version_published/1',
  SkyEmissionComputed: 'sunrey.civic_integrity.sky_emission_computed/1',
  SkySettlementRecorded: 'sunrey.civic_integrity.sky_settlement_recorded/1',
  SkyDistributionReversed: 'sunrey.civic_integrity.sky_distribution_reversed/1',
  SkyVoucherIssued: 'sunrey.civic_integrity.sky_voucher_issued/1',
  SkyVoucherRedeemed: 'sunrey.civic_integrity.sky_voucher_redeemed/1',
  SkyListingApproved: 'sunrey.civic_integrity.sky_listing_approved/1',
};