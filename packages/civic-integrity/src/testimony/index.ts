export {
  TESTIMONY_VAULT_PLANE_ENABLED,
  assertTestimonyVaultCapabilityInactive,
  assertTestimonyVaultPlaneDisabled,
  assertTestimonyVaultSimulationPosture,
} from './posture.ts';

export {
  TESTIMONY_ANCHOR_SCHEMA,
  TESTIMONY_COMMITMENT_SCHEMA,
  type MonthBucket,
  type TestimonyIntakeRecordV1,
  type TestimonyPublicMetadataV1,
} from './public-metadata.ts';

export type { RandomBytesPort } from './random.ts';
export { productionRandomBytesPort } from './random.ts';