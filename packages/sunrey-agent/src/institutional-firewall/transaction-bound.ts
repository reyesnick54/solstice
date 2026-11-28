import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import { agentFirewallContentHash, agentFirewallHmacHex, agentFirewallVerifyHmac } from './signing.ts';
import type { AgentFirewallRefusalCode, TransactionBoundTerms } from './types.ts';

function termsPayload(terms: Omit<TransactionBoundTerms, 'termsHash' | 'bindingSignatureHex'>): string {
  return [
    terms.authorizationId,
    terms.agentId,
    terms.institutionId,
    terms.accountRef,
    terms.recipientRef,
    terms.amountMinor.toString(),
    terms.currency,
    terms.assetRef,
    terms.purposeCode,
    terms.economicActionType,
    terms.expiresAt,
  ].join('\u001f');
}

export function issueTransactionBoundAuthorization(input: {
  readonly agentId: string;
  readonly institutionId: string;
  readonly accountRef: string;
  readonly recipientRef: string;
  readonly amountMinor: bigint;
  readonly currency: string;
  readonly assetRef: string;
  readonly purposeCode: string;
  readonly economicActionType: string;
  readonly expiresAt: UtcInstant;
  readonly institutionSigningSecretUtf8: string;
}): TransactionBoundTerms {
  const authorizationId = `txb_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
  const base = {
    authorizationId,
    agentId: input.agentId,
    institutionId: input.institutionId,
    accountRef: input.accountRef,
    recipientRef: input.recipientRef,
    amountMinor: input.amountMinor,
    currency: input.currency,
    assetRef: input.assetRef,
    purposeCode: input.purposeCode,
    economicActionType: input.economicActionType,
    expiresAt: input.expiresAt,
  };
  const termsHash = agentFirewallContentHash([termsPayload(base)]);
  const bindingSignatureHex = agentFirewallHmacHex(
    input.institutionSigningSecretUtf8,
    `${termsHash}\u001f${termsPayload(base)}`,
  );
  return Object.freeze({
    ...base,
    termsHash,
    bindingSignatureHex,
  });
}

export function verifyTransactionBoundAuthorization(input: {
  readonly terms: TransactionBoundTerms;
  readonly institutionSigningSecretUtf8: string;
  readonly now: UtcInstant;
  readonly expected: {
    readonly recipientRef: string;
    readonly amountMinor: bigint;
    readonly currency: string;
    readonly assetRef: string;
    readonly purposeCode: string;
  };
}): { readonly ok: true } | { readonly ok: false; readonly codes: readonly AgentFirewallRefusalCode[] } {
  const codes: AgentFirewallRefusalCode[] = [];
  if (Date.parse(input.now) >= Date.parse(input.terms.expiresAt)) {
    codes.push('TRANSACTION_TERMS_MISMATCH');
  }
  const base = {
    authorizationId: input.terms.authorizationId,
    agentId: input.terms.agentId,
    institutionId: input.terms.institutionId,
    accountRef: input.terms.accountRef,
    recipientRef: input.terms.recipientRef,
    amountMinor: input.terms.amountMinor,
    currency: input.terms.currency,
    assetRef: input.terms.assetRef,
    purposeCode: input.terms.purposeCode,
    economicActionType: input.terms.economicActionType,
    expiresAt: input.terms.expiresAt,
  };
  const expectedHash = agentFirewallContentHash([termsPayload(base)]);
  if (expectedHash !== input.terms.termsHash) {
    codes.push('TRANSACTION_TERMS_MISMATCH');
  }
  const sigOk = agentFirewallVerifyHmac(
    input.institutionSigningSecretUtf8,
    `${input.terms.termsHash}\u001f${termsPayload(base)}`,
    input.terms.bindingSignatureHex,
  );
  if (!sigOk) {
    codes.push('TRANSACTION_TERMS_MISMATCH');
  }
  if (input.terms.recipientRef !== input.expected.recipientRef) {
    codes.push('BENEFICIARY_SUBSTITUTION');
  }
  if (
    input.terms.amountMinor !== input.expected.amountMinor ||
    input.terms.currency !== input.expected.currency ||
    input.terms.assetRef !== input.expected.assetRef ||
    input.terms.purposeCode !== input.expected.purposeCode
  ) {
    codes.push('TRANSACTION_TERMS_MISMATCH');
  }
  const unique = [...new Set(codes)];
  if (unique.length > 0) {
    return { ok: false, codes: Object.freeze(unique) };
  }
  return { ok: true };
}