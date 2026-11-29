import {
  CRYPTOGRAPHIC_ASSURANCE_CAPABILITY_ID,
  CRYPTOGRAPHIC_ASSURANCE_POSTURE,
  CRYPTOGRAPHIC_ASSURANCE_SCHEMA_VERSION,
} from './constants.ts';

export const SFF3_CRYPTOGRAPHIC_ASSURANCE_CAPABILITY = Object.freeze({
  capabilityId: CRYPTOGRAPHIC_ASSURANCE_CAPABILITY_ID,
  schemaVersion: CRYPTOGRAPHIC_ASSURANCE_SCHEMA_VERSION,
  family: 'SFF3_CROSS_CUTTING' as const,
  ...CRYPTOGRAPHIC_ASSURANCE_POSTURE,
  integrates: Object.freeze([
    'packages/security',
    'packages/sovereign-financial-fabric/src/nexus/messaging',
    'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent',
    'packages/sovereign-financial-fabric/src/nexus/verified-economic-receipt',
    'packages/payments/src/prism-economic-settlement-capsule',
    'packages/sunrey-chain',
  ]),
});