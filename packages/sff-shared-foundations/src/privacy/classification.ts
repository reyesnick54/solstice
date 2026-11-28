/**
 * Privacy classification and permitted disclosure for SFF 3.0 protocol objects.
 */

export const PRIVACY_CLASSES = [
  'PUBLIC_METADATA',
  'INSTITUTIONAL_CONFIDENTIAL',
  'CUSTOMER_SENSITIVE',
  'FINANCIAL_AUTHORIZATION',
  'PROVIDER_CREDENTIAL',
  'EVIDENCE_SEALED',
] as const;

export type PrivacyClass = (typeof PRIVACY_CLASSES)[number];

export type DisclosureRule = {
  readonly mayAppearInPublicCommitment: boolean;
  readonly mayAppearInProviderPayload: boolean;
  readonly mayAppearInCrossTenantBus: boolean;
  readonly redactFieldsInCommitment: readonly string[];
};

export const DEFAULT_DISCLOSURE_BY_CLASS: Readonly<Record<PrivacyClass, DisclosureRule>> = Object.freeze({
  PUBLIC_METADATA: Object.freeze({
    mayAppearInPublicCommitment: true,
    mayAppearInProviderPayload: true,
    mayAppearInCrossTenantBus: true,
    redactFieldsInCommitment: Object.freeze([]),
  }),
  INSTITUTIONAL_CONFIDENTIAL: Object.freeze({
    mayAppearInPublicCommitment: false,
    mayAppearInProviderPayload: true,
    mayAppearInCrossTenantBus: false,
    redactFieldsInCommitment: Object.freeze(['legalName', 'registrationNumber', 'accountNumber']),
  }),
  CUSTOMER_SENSITIVE: Object.freeze({
    mayAppearInPublicCommitment: false,
    mayAppearInProviderPayload: false,
    mayAppearInCrossTenantBus: false,
    redactFieldsInCommitment: Object.freeze(['actorId', 'beneficiary', 'personalDataRef']),
  }),
  FINANCIAL_AUTHORIZATION: Object.freeze({
    mayAppearInPublicCommitment: false,
    mayAppearInProviderPayload: false,
    mayAppearInCrossTenantBus: false,
    redactFieldsInCommitment: Object.freeze(['authorizationDigest', 'executionAuthorityRef']),
  }),
  PROVIDER_CREDENTIAL: Object.freeze({
    mayAppearInPublicCommitment: false,
    mayAppearInProviderPayload: true,
    mayAppearInCrossTenantBus: false,
    redactFieldsInCommitment: Object.freeze(['credentialRef', 'apiKeyRef']),
  }),
  EVIDENCE_SEALED: Object.freeze({
    mayAppearInPublicCommitment: true,
    mayAppearInProviderPayload: false,
    mayAppearInCrossTenantBus: false,
    redactFieldsInCommitment: Object.freeze(['payload']),
  }),
});

export const OBJECT_PRIVACY_CLASS: Readonly<Record<string, PrivacyClass>> = Object.freeze({
  InstitutionalAccountReference: 'INSTITUTIONAL_CONFIDENTIAL',
  InstitutionalStateAttestation: 'INSTITUTIONAL_CONFIDENTIAL',
  LedgerStateCommitment: 'PUBLIC_METADATA',
  EconomicIntent: 'CUSTOMER_SENSITIVE',
  AuthorizationReference: 'FINANCIAL_AUTHORIZATION',
  FinancialReservation: 'FINANCIAL_AUTHORIZATION',
  EconomicSettlementCapsule: 'INSTITUTIONAL_CONFIDENTIAL',
  SettlementLeg: 'INSTITUTIONAL_CONFIDENTIAL',
  SettlementEvidence: 'EVIDENCE_SEALED',
  AtlasSettlementCertificate: 'EVIDENCE_SEALED',
  NexusEconomicMessage: 'INSTITUTIONAL_CONFIDENTIAL',
  ProofOfEconomicIntent: 'CUSTOMER_SENSITIVE',
  EconomicReceipt: 'PUBLIC_METADATA',
  ProviderFinalityEvidence: 'PROVIDER_CREDENTIAL',
  EconomicCorrelationBundle: 'INSTITUTIONAL_CONFIDENTIAL',
});

export function commitmentSafeProjection<T extends Record<string, unknown>>(
  objectType: string,
  record: T,
): Record<string, unknown> {
  const privacyClass = OBJECT_PRIVACY_CLASS[objectType];
  if (!privacyClass) {
    throw new TypeError(`unknown protocol object type for privacy: ${objectType}`);
  }
  const rule = DEFAULT_DISCLOSURE_BY_CLASS[privacyClass];
  const out: Record<string, unknown> = { ...record };
  if (!rule.mayAppearInPublicCommitment) {
    for (const field of rule.redactFieldsInCommitment) {
      if (field in out) {
        out[field] = '[REDACTED]';
      }
    }
  }
  return out;
}