/**
 * Threshold Testimony Vault (Wave 10) — public surface excludes raw plaintext bytes
 * except through partner simulation helpers; aggregation imports plaintext types directly.
 */

export {
  TESTIMONY_VAULT_ENABLED,
  TESTIMONY_COMMITMENT_SCHEMA,
  TESTIMONY_PROHIBITED_FIELDS,
  brandCustodianId,
  brandCustodianSetId,
  brandPartnerId,
  brandTestimonyId,
  parseMonthBucket,
} from './types.ts';

export type {
  CustodianId,
  CustodianSetId,
  MonthBucket,
  PartnerId,
  TestimonyCommitmentV1,
  TestimonyId,
  TestimonyProhibitedField,
} from './types.ts';

export {
  TESTIMONY_VAULT_PUBLICATION_ENABLED,
  TESTIMONY_VAULT_SIMULATION_ONLY,
  assertTestimonyVaultDisabledForWave10,
} from './flags.ts';
export {
  TESTIMONY_PARTNER_ENVELOPE_SCHEMA,
  sealTestimonyAtPartner,
  openTestimonyPlaintextAtPartner,
  type TestimonyCiphertextRecordV1,
  type TestimonyIntakeBundleV1,
  type TestimonyPartnerEnvelopeV1,
} from './envelope.ts';
export {
  TESTIMONY_PUBLIC_ARTIFACT_SCHEMA,
  validateTestimonyPublicAnchor,
  type TestimonyPublicAnchorV1,
} from './public-artifact.ts';
export { sealTestimonyHybridShare, openTestimonyHybridShare } from './hybrid-seal.ts';
export {
  buildSimulationCustodianDirectory,
  SIMULATION_CUSTODIAN_SET_ID,
  type SimulationCustodianV1,
} from './simulation-custodians.ts';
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