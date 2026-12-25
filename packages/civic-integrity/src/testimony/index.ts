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
  TESTIMONY_VAULT_ENABLED,
  TESTIMONY_VAULT_CAPABILITY_ID,
  TESTIMONY_SHAMIR_THRESHOLD,
  TESTIMONY_SHAMIR_SHARE_COUNT,
  TESTIMONY_LEGAL_REVIEW_STATE,
} from './params.ts';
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
export type { TestimonyVaultError, TestimonyVaultErrorCode } from './errors.ts';