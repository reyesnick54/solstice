import { sffObjectSchema, SFF_PROTOCOL_VERSION } from '@solstice/sff-shared-foundations';

export const PEI_CAPABILITY_ID = 'sunrey-nexus-proof-of-economic-intent' as const;
export const PEI_REFERENCE = 'SFF3-040' as const;
export const PEI_SCHEMA_VERSION = 'sunrey.nexus.proof-of-economic-intent.v1' as const;
export const PEI_PROTOCOL_VERSION = SFF_PROTOCOL_VERSION;
export const PEI_OBJECT_SCHEMA = sffObjectSchema('proof-of-economic-intent');

export const PEI_SIGNATURE_ALGORITHM = 'HMAC-SHA256-SIMULATION' as const;
export const PEI_SIGNATURE_DOMAIN = 'SFF_PROOF_OF_ECONOMIC_INTENT_SIGNATURE_V1' as const;
export const PEI_ECONOMIC_TERMS_DOMAIN = 'SFF_PROOF_OF_ECONOMIC_INTENT_V1' as const;
export const PEI_PAYLOAD_HIDING_SALT_DOMAIN = 'SFF_PROOF_OF_ECONOMIC_INTENT_V1' as const;

export const PEI_EVIDENCE_KIND = 'NEXUS_PROOF_OF_ECONOMIC_INTENT' as const;
export const PEI_CONSUMPTION_EVIDENCE_KIND = 'NEXUS_PEI_INSTRUCTION_CONSUMPTION' as const;

export const PEI_PROOF_CLASSIFICATIONS = [
  'AUTHENTICATED_COMMUNICATION',
  'SIGNED_COMMERCIAL_PROPOSAL',
  'VERIFIED_ECONOMIC_INSTRUCTION',
  'MANDATE_BOUND_INSTRUCTION',
  'AUTHORIZATION_REQUEST',
  'EXECUTION_AUTHORITY_REFERENCE',
  'REVOKED',
  'EXPIRED',
  'DISPUTED',
  'INVALID',
] as const;

export type PeiProofClassification = (typeof PEI_PROOF_CLASSIFICATIONS)[number];

export const PEI_CONSUMPTION_MODES = ['SINGLE_USE', 'BOUNDED_MULTI_USE', 'RECURRING_MANDATE', 'PARTIAL_FULFILLMENT'] as const;
export type PeiConsumptionMode = (typeof PEI_CONSUMPTION_MODES)[number];

export const PEI_DISCLOSURE_PROFILES = [
  'ORIGINAL_PARTICIPANTS',
  'AUTHORIZED_FINANCIAL_INSTITUTION',
  'MERCHANT_COUNTERPARTY',
  'APPROVED_AUDITOR',
  'REGULATOR',
  'EXTERNAL_VERIFIER',
] as const;

export type PeiDisclosureProfile = (typeof PEI_DISCLOSURE_PROFILES)[number];