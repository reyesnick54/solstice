/**
 * Cryptographic key separation requirements (specification only — no key material here).
 */

export const CRYPTOGRAPHIC_KEY_PURPOSES = [
  'COMMUNICATION',
  'USER_IDENTITY',
  'FINANCIAL_AUTHORIZATION',
  'PROVIDER_AUTHENTICATION',
  'CUSTODY',
  'VALIDATOR_GOVERNANCE',
] as const;

export type CryptographicKeyPurpose = (typeof CRYPTOGRAPHIC_KEY_PURPOSES)[number];

export type KeySeparationRule = {
  readonly purpose: CryptographicKeyPurpose;
  readonly maySignFinancialAuthorization: boolean;
  readonly maySignEvidenceSeal: boolean;
  readonly mayDeriveCustodyAddresses: boolean;
  readonly allowedSignatureDomains: readonly string[];
};

export const KEY_SEPARATION_RULES: Readonly<Record<CryptographicKeyPurpose, KeySeparationRule>> =
  Object.freeze({
    COMMUNICATION: Object.freeze({
      purpose: 'COMMUNICATION',
      maySignFinancialAuthorization: false,
      maySignEvidenceSeal: false,
      mayDeriveCustodyAddresses: false,
      allowedSignatureDomains: Object.freeze(['SFF_TRANSPORT_ENVELOPE_V1']),
    }),
    USER_IDENTITY: Object.freeze({
      purpose: 'USER_IDENTITY',
      maySignFinancialAuthorization: false,
      maySignEvidenceSeal: false,
      mayDeriveCustodyAddresses: false,
      allowedSignatureDomains: Object.freeze(['SFF_USER_PRESENTATION_V1']),
    }),
    FINANCIAL_AUTHORIZATION: Object.freeze({
      purpose: 'FINANCIAL_AUTHORIZATION',
      maySignFinancialAuthorization: true,
      maySignEvidenceSeal: false,
      mayDeriveCustodyAddresses: false,
      allowedSignatureDomains: Object.freeze(['SFF_EXECUTION_AUTHORITY_V1', 'SFF_KERNEL_DECISION_V1']),
    }),
    PROVIDER_AUTHENTICATION: Object.freeze({
      purpose: 'PROVIDER_AUTHENTICATION',
      maySignFinancialAuthorization: false,
      maySignEvidenceSeal: false,
      mayDeriveCustodyAddresses: false,
      allowedSignatureDomains: Object.freeze(['SFF_PROVIDER_WEBHOOK_V1', 'SFF_PROVIDER_FINALITY_V1']),
    }),
    CUSTODY: Object.freeze({
      purpose: 'CUSTODY',
      maySignFinancialAuthorization: false,
      maySignEvidenceSeal: false,
      mayDeriveCustodyAddresses: true,
      allowedSignatureDomains: Object.freeze(['SFF_CUSTODY_INSTRUCTION_V1']),
    }),
    VALIDATOR_GOVERNANCE: Object.freeze({
      purpose: 'VALIDATOR_GOVERNANCE',
      maySignFinancialAuthorization: false,
      maySignEvidenceSeal: true,
      mayDeriveCustodyAddresses: false,
      allowedSignatureDomains: Object.freeze(['SFF_MONETARY_GOVERNANCE_V1', 'SFF_EVIDENCE_NOTARIZATION_V1']),
    }),
  });

export function assertKeyPurposeForDomain(
  purpose: CryptographicKeyPurpose,
  signatureDomain: string,
): void {
  const rule = KEY_SEPARATION_RULES[purpose];
  if (!(rule.allowedSignatureDomains as readonly string[]).includes(signatureDomain)) {
    throw new Error(`KEY_SEPARATION_VIOLATION: ${purpose} may not sign ${signatureDomain}`);
  }
}