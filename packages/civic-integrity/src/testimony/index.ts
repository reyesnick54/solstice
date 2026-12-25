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
  buildSimulationCustodianSetV1,
  SIMULATION_CUSTODIAN_SET_ID,
  type SimulationCustodianV1,
} from './simulation-custodians.ts';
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