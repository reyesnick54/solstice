import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import type { AgentActionClass } from '../taxonomy.ts';
import { agentFirewallContentHash, agentFirewallHmacHex, agentFirewallVerifyHmac } from './signing.ts';
import type { AgentCapabilityAudience, AgentCapabilityCredential, AgentFirewallRefusalCode } from './types.ts';

function audiencePayload(audience: AgentCapabilityAudience): string {
  return [
    audience.agentId,
    audience.institutionId,
    audience.accountRef,
    audience.operationId,
  ].join('\u001f');
}

function credentialPayload(input: {
  readonly credentialId: string;
  readonly audience: AgentCapabilityAudience;
  readonly permittedAction: AgentActionClass;
  readonly issuedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly nonce: string;
}): string {
  return [
    input.credentialId,
    audiencePayload(input.audience),
    input.permittedAction,
    input.issuedAt,
    input.expiresAt,
    input.nonce,
  ].join('\u001f');
}

export function issueAgentCapabilityCredential(input: {
  readonly audience: AgentCapabilityAudience;
  readonly permittedAction: AgentActionClass;
  readonly issuedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly communicationSecretUtf8: string;
  readonly nonce?: string;
}): AgentCapabilityCredential {
  const credentialId = `agcap_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
  const nonce = input.nonce ?? randomUUID();
  const payload = credentialPayload({
    credentialId,
    audience: input.audience,
    permittedAction: input.permittedAction,
    issuedAt: input.issuedAt,
    expiresAt: input.expiresAt,
    nonce,
  });
  return Object.freeze({
    credentialId,
    audience: Object.freeze({ ...input.audience }),
    permittedAction: input.permittedAction,
    issuedAt: input.issuedAt,
    expiresAt: input.expiresAt,
    nonce,
    signatureHex: agentFirewallHmacHex(input.communicationSecretUtf8, payload),
  });
}

export function verifyAgentCapabilityCredential(input: {
  readonly credential: AgentCapabilityCredential;
  readonly expectedAudience: AgentCapabilityAudience;
  readonly permittedAction: AgentActionClass;
  readonly communicationSecretUtf8: string;
  readonly now: UtcInstant;
  readonly seenNonces: ReadonlySet<string>;
}): { readonly ok: true } | { readonly ok: false; readonly codes: readonly AgentFirewallRefusalCode[] } {
  const codes: AgentFirewallRefusalCode[] = [];
  if (Date.parse(input.now) >= Date.parse(input.credential.expiresAt)) {
    codes.push('CAPABILITY_EXPIRED');
  }
  if (input.seenNonces.has(input.credential.nonce)) {
    codes.push('CAPABILITY_REPLAY');
  }
  const aud = input.credential.audience;
  const exp = input.expectedAudience;
  if (
    aud.agentId !== exp.agentId ||
    aud.institutionId !== exp.institutionId ||
    aud.accountRef !== exp.accountRef ||
    aud.operationId !== exp.operationId
  ) {
    codes.push('CAPABILITY_AUDIENCE_MISMATCH');
    codes.push('CROSS_TENANT_REUSE');
  }
  if (input.credential.permittedAction !== input.permittedAction) {
    codes.push('CAPABILITY_AUDIENCE_MISMATCH');
  }
  const payload = credentialPayload({
    credentialId: input.credential.credentialId,
    audience: input.credential.audience,
    permittedAction: input.credential.permittedAction,
    issuedAt: input.credential.issuedAt,
    expiresAt: input.credential.expiresAt,
    nonce: input.credential.nonce,
  });
  if (!agentFirewallVerifyHmac(input.communicationSecretUtf8, payload, input.credential.signatureHex)) {
    codes.push('AGENT_IDENTITY_INVALID');
  }
  const unique = [...new Set(codes)];
  if (unique.length > 0) {
    return { ok: false, codes: Object.freeze(unique) };
  }
  return { ok: true };
}

export function capabilityCredentialFingerprint(credential: AgentCapabilityCredential): string {
  return agentFirewallContentHash([
    credential.credentialId,
    audiencePayload(credential.audience),
    credential.permittedAction,
    credential.nonce,
    credential.signatureHex,
  ]);
}