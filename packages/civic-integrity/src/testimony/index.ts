export {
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
export {
  activateTestimonyCustodianSet,
  computeTestimonyCustodianSetDigest,
  custodianSetMemberFromSimulation,
  maxSharesCompulsibleInJurisdiction,
  testimonyCustodianSetRotationDue,
  type ActivateCustodianSetOutcome,
  type CustodianSetMemberPublicV1,
} from './custodian-set-ceremony.ts';
export {
  renewedTestimonyCustodianShares,
  verifyRenewedSharesPreserveDataKey,
} from './share-rotation.ts';
export {
  testimonyShareCommitmentDigest,
  testimonySubShareCommitmentDigest,
} from './share-commitment.ts';
export {
  combineTestimonySharesForVerification,
  splitTestimonyDataKey,
  type TestimonyCustodianShare,
} from './shares.ts';