import { assertKeyPurposeForDomain, KEY_SEPARATION_RULES } from '../../../sff-shared-foundations/src/keys/key-separation.ts';
import type { SeiKeyRole } from './types.ts';

const SEI_TO_SFF_PURPOSE = Object.freeze({
  COMMUNICATION_ENCRYPTION: 'COMMUNICATION',
  COMMUNICATION_AUTHENTICATION: 'COMMUNICATION',
  DEVICE_IDENTITY: 'USER_IDENTITY',
  ECONOMIC_INTENT_SIGNING: 'USER_IDENTITY',
  FINANCIAL_AUTHORIZATION: 'FINANCIAL_AUTHORIZATION',
  WALLET_CUSTODY: 'CUSTODY',
  BLOCKCHAIN_VALIDATOR: 'VALIDATOR_GOVERNANCE',
} as const satisfies Record<SeiKeyRole, keyof typeof KEY_SEPARATION_RULES>);

export function seiKeyMaySignDomain(role: SeiKeyRole, signatureDomain: string): boolean {
  const purpose = SEI_TO_SFF_PURPOSE[role];
  const rule = KEY_SEPARATION_RULES[purpose];
  return (rule.allowedSignatureDomains as readonly string[]).includes(signatureDomain);
}

export function assertSeiCommunicationKeyNotFinancial(role: SeiKeyRole, signatureDomain: string): void {
  if (role === 'COMMUNICATION_AUTHENTICATION' || role === 'COMMUNICATION_ENCRYPTION') {
    if (signatureDomain.startsWith('SFF_EXECUTION_AUTHORITY') || signatureDomain.startsWith('SFF_KERNEL')) {
      throw new Error('KEY_SEPARATION_VIOLATION: communication key used for financial signing');
    }
  }
  assertKeyPurposeForDomain(SEI_TO_SFF_PURPOSE[role], signatureDomain);
}

export function communicationKeyCompromiseDoesNotGrantFinancialAuthority(role: SeiKeyRole): boolean {
  const purpose = SEI_TO_SFF_PURPOSE[role];
  return KEY_SEPARATION_RULES[purpose].maySignFinancialAuthorization === false;
}