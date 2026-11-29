/**
 * Key separation matrix — messaging credentials must not imply custody or execution.
 */

import { APPLICATION_KEY_PURPOSES, CHAIN_KEY_PURPOSES, isKeyPurpose } from '@solstice/security';

export type KeySeparationDomain =
  | 'BLOCKCHAIN_VALIDATOR'
  | 'NATIVE_WALLET'
  | 'CUSTODY'
  | 'MONETARY_GOVERNANCE'
  | 'USER_IDENTITY'
  | 'INSTITUTIONAL_IDENTITY'
  | 'DEVICE_IDENTITY'
  | 'AI_AGENT'
  | 'MACHINE_IDENTITY'
  | 'COMMUNICATION_AUTH'
  | 'MESSAGE_ENCRYPTION'
  | 'ECONOMIC_INTENT'
  | 'FINANCIAL_AUTHORIZATION'
  | 'SETTLEMENT_EVIDENCE'
  | 'PROVIDER_AUTH'
  | 'ADMINISTRATION';

export type KeySeparationRow = {
  readonly domain: KeySeparationDomain;
  readonly allowedPurposes: readonly string[];
  readonly forbiddenPurposes: readonly string[];
  readonly mustNotGrant: readonly string[];
};

export const KEY_SEPARATION_MATRIX: readonly KeySeparationRow[] = Object.freeze([
  {
    domain: 'MESSAGE_ENCRYPTION',
    allowedPurposes: ['NEXUS_MESSAGING_DEVICE', 'DATA_ENCRYPTION'],
    forbiddenPurposes: ['EXECUTION_AUTHORITY_SIGNING', 'WALLET_SIGNING', 'VALIDATOR_CONSENSUS_SIGNING'],
    mustNotGrant: ['custody', 'financial_execution', 'Execution Authority'],
  },
  {
    domain: 'FINANCIAL_AUTHORIZATION',
    allowedPurposes: ['EXECUTION_AUTHORITY_SIGNING'],
    forbiddenPurposes: ['NEXUS_MESSAGING_DEVICE', 'WEBHOOK_SIGNING'],
    mustNotGrant: ['messaging_membership', 'plaintext_relay_decrypt'],
  },
  {
    domain: 'AI_AGENT',
    allowedPurposes: ['SERVICE_AUTHENTICATION'],
    forbiddenPurposes: [
      'EXECUTION_AUTHORITY_SIGNING',
      'WALLET_SIGNING',
      'VALIDATOR_CONSENSUS_SIGNING',
      'BACKUP_ENCRYPTION',
    ],
    mustNotGrant: ['raw_private_key', 'custody_signing', 'Execution Authority issuance'],
  },
  {
    domain: 'CUSTODY',
    allowedPurposes: ['WALLET_SIGNING', 'DATA_ENCRYPTION'],
    forbiddenPurposes: ['WEBHOOK_SIGNING', 'SESSION_SIGNING', 'NEXUS_MESSAGING_DEVICE'],
    mustNotGrant: ['user_session', 'messaging_epoch_control'],
  },
  {
    domain: 'BLOCKCHAIN_VALIDATOR',
    allowedPurposes: ['VALIDATOR_CONSENSUS_SIGNING', 'BLOCK_PROPOSAL_SIGNING', 'P2P_IDENTITY'],
    forbiddenPurposes: ['EXECUTION_AUTHORITY_SIGNING', 'WEBHOOK_SIGNING'],
    mustNotGrant: ['ledger_posting', 'customer_withdrawal'],
  },
]);

export type KeySeparationViolation = {
  readonly domain: KeySeparationDomain;
  readonly purpose: string;
  readonly reason: string;
};

export function evaluateKeySeparation(
  domain: KeySeparationDomain,
  purpose: string,
): { readonly ok: true } | { readonly ok: false; readonly violation: KeySeparationViolation } {
  const row = KEY_SEPARATION_MATRIX.find((item) => item.domain === domain);
  if (!row) {
    return { ok: false, violation: { domain, purpose, reason: 'unknown separation domain' } };
  }
  if (row.forbiddenPurposes.includes(purpose)) {
    return {
      ok: false,
      violation: {
        domain,
        purpose,
        reason: `purpose forbidden in domain ${domain}`,
      },
    };
  }
  if (!row.allowedPurposes.includes(purpose) && isKeyPurpose(purpose)) {
    return {
      ok: false,
      violation: {
        domain,
        purpose,
        reason: `purpose not listed as allowed for domain ${domain}`,
      },
    };
  }
  return { ok: true };
}

export function messagingCredentialGrantsFinancialAuthority(purpose: string): boolean {
  if (purpose === 'NEXUS_MESSAGING_DEVICE') {
    return false;
  }
  return purpose === 'EXECUTION_AUTHORITY_SIGNING' || purpose === 'WALLET_SIGNING';
}

export function allRegisteredPurposesAreKnown(): boolean {
  const known = new Set<string>([...APPLICATION_KEY_PURPOSES, ...CHAIN_KEY_PURPOSES, 'NEXUS_MESSAGING_DEVICE']);
  for (const row of KEY_SEPARATION_MATRIX) {
    for (const purpose of [...row.allowedPurposes, ...row.forbiddenPurposes]) {
      if (purpose !== 'NEXUS_MESSAGING_DEVICE' && !known.has(purpose) && !isKeyPurpose(purpose)) {
        return false;
      }
    }
  }
  return true;
}