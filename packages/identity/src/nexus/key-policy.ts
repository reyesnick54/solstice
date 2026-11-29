import type { SeiKeyRole } from './types.ts';

const COMMUNICATION_DOMAINS = Object.freeze(['SFF_TRANSPORT_ENVELOPE_V1']);
const FINANCIAL_DOMAINS = Object.freeze(['SFF_EXECUTION_AUTHORITY_V1', 'SFF_KERNEL_DECISION_V1']);

const ROLE_ALLOWED_DOMAINS: Readonly<Record<SeiKeyRole, readonly string[]>> = Object.freeze({
  COMMUNICATION_ENCRYPTION: COMMUNICATION_DOMAINS,
  COMMUNICATION_AUTHENTICATION: COMMUNICATION_DOMAINS,
  DEVICE_IDENTITY: Object.freeze(['SFF_USER_PRESENTATION_V1']),
  ECONOMIC_INTENT_SIGNING: Object.freeze(['SFF_USER_PRESENTATION_V1']),
  FINANCIAL_AUTHORIZATION: FINANCIAL_DOMAINS,
  WALLET_CUSTODY: Object.freeze(['SFF_CUSTODY_INSTRUCTION_V1']),
  BLOCKCHAIN_VALIDATOR: Object.freeze(['SFF_MONETARY_GOVERNANCE_V1', 'SFF_EVIDENCE_NOTARIZATION_V1']),
});

const ROLE_MAY_SIGN_FINANCIAL: Readonly<Record<SeiKeyRole, boolean>> = Object.freeze({
  COMMUNICATION_ENCRYPTION: false,
  COMMUNICATION_AUTHENTICATION: false,
  DEVICE_IDENTITY: false,
  ECONOMIC_INTENT_SIGNING: false,
  FINANCIAL_AUTHORIZATION: true,
  WALLET_CUSTODY: false,
  BLOCKCHAIN_VALIDATOR: false,
});

export function seiKeyMaySignDomain(role: SeiKeyRole, signatureDomain: string): boolean {
  return (ROLE_ALLOWED_DOMAINS[role] as readonly string[]).includes(signatureDomain);
}

export function assertSeiCommunicationKeyNotFinancial(role: SeiKeyRole, signatureDomain: string): void {
  if (role === 'COMMUNICATION_AUTHENTICATION' || role === 'COMMUNICATION_ENCRYPTION') {
    if ((FINANCIAL_DOMAINS as readonly string[]).includes(signatureDomain)) {
      throw new Error('KEY_SEPARATION_VIOLATION: communication key used for financial signing');
    }
  }
  if (!seiKeyMaySignDomain(role, signatureDomain)) {
    throw new Error(`KEY_SEPARATION_VIOLATION: ${role} may not sign ${signatureDomain}`);
  }
}

export function communicationKeyCompromiseDoesNotGrantFinancialAuthority(role: SeiKeyRole): boolean {
  return ROLE_MAY_SIGN_FINANCIAL[role] === false;
}