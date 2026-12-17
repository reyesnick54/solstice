import { randomUUID } from 'node:crypto';

import { isExpired } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';
import { secureRandomHex } from '@solstice/security';
import { isReyBeamGatewayAction, type ReyBeamGatewayAction } from './actions.ts';
import { refuse, type ReyBeamGatewayRefusal } from './refusal.ts';
import { reyBeamGatewayHmacHex, reyBeamGatewayVerifyHmac } from './signing.ts';

export const REYBEAM_AGENT_CAPABILITY_TOKEN_VERSION = 'reybeam.agent-capability/v1' as const;

export type ReyBeamAgentCapabilityToken = {
  readonly version: typeof REYBEAM_AGENT_CAPABILITY_TOKEN_VERSION;
  readonly tokenId: string;
  readonly identityId: string;
  readonly deviceId: string;
  readonly agentId: string;
  readonly allowedActions: readonly ReyBeamGatewayAction[];
  readonly issuedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly signatureHex: string;
};

function capabilityPayload(input: {
  readonly version: typeof REYBEAM_AGENT_CAPABILITY_TOKEN_VERSION;
  readonly tokenId: string;
  readonly identityId: string;
  readonly deviceId: string;
  readonly agentId: string;
  readonly allowedActions: readonly ReyBeamGatewayAction[];
  readonly issuedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
}): string {
  return [
    input.version,
    input.tokenId,
    input.identityId,
    input.deviceId,
    input.agentId,
    input.allowedActions.join(','),
    input.issuedAt,
    input.expiresAt,
  ].join('\u001f');
}

export function issueReyBeamAgentCapabilityToken(input: {
  readonly identityId: string;
  readonly deviceId: string;
  readonly agentId: string;
  readonly allowedActions: readonly ReyBeamGatewayAction[];
  readonly issuedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly signingSecretUtf8: string;
  readonly tokenId?: string;
}): ReyBeamAgentCapabilityToken {
  const tokenId = input.tokenId ?? `rbcap_${secureRandomHex(12)}`;
  const version = REYBEAM_AGENT_CAPABILITY_TOKEN_VERSION;
  const payload = capabilityPayload({
    version,
    tokenId,
    identityId: input.identityId,
    deviceId: input.deviceId,
    agentId: input.agentId,
    allowedActions: input.allowedActions,
    issuedAt: input.issuedAt,
    expiresAt: input.expiresAt,
  });
  return Object.freeze({
    version,
    tokenId,
    identityId: input.identityId,
    deviceId: input.deviceId,
    agentId: input.agentId,
    allowedActions: Object.freeze([...input.allowedActions]),
    issuedAt: input.issuedAt,
    expiresAt: input.expiresAt,
    signatureHex: reyBeamGatewayHmacHex(input.signingSecretUtf8, payload),
  });
}

export function parseReyBeamAgentCapabilityToken(
  raw: unknown,
): { readonly ok: true; readonly token: ReyBeamAgentCapabilityToken } | { readonly ok: false; readonly refusal: ReyBeamGatewayRefusal } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, refusal: refuse('CAPABILITY_MALFORMED', 'agent-capability token must be a JSON object') };
  }
  const row = raw as Record<string, unknown>;
  if (row.version !== REYBEAM_AGENT_CAPABILITY_TOKEN_VERSION) {
    return { ok: false, refusal: refuse('CAPABILITY_MALFORMED', 'unsupported agent-capability token version') };
  }
  for (const key of ['tokenId', 'identityId', 'deviceId', 'agentId', 'issuedAt', 'expiresAt', 'signatureHex'] as const) {
    if (typeof row[key] !== 'string' || row[key].length === 0) {
      return { ok: false, refusal: refuse('CAPABILITY_MALFORMED', `agent-capability token field ${key} is invalid`) };
    }
  }
  if (!Array.isArray(row.allowedActions) || row.allowedActions.length === 0) {
    return { ok: false, refusal: refuse('CAPABILITY_MALFORMED', 'allowedActions must be a non-empty array') };
  }
  const allowedActions = row.allowedActions as unknown[];
  for (const action of allowedActions) {
    if (typeof action !== 'string' || !isReyBeamGatewayAction(action)) {
      return { ok: false, refusal: refuse('CAPABILITY_MALFORMED', 'allowedActions must be valid ReyBeam gateway actions') };
    }
  }
  return {
    ok: true,
    token: Object.freeze({
      version: REYBEAM_AGENT_CAPABILITY_TOKEN_VERSION,
      tokenId: row.tokenId as string,
      identityId: row.identityId as string,
      deviceId: row.deviceId as string,
      agentId: row.agentId as string,
      allowedActions: Object.freeze([...allowedActions] as ReyBeamGatewayAction[]),
      issuedAt: row.issuedAt as UtcInstant,
      expiresAt: row.expiresAt as UtcInstant,
      signatureHex: row.signatureHex as string,
    }),
  };
}

export function decodeReyBeamAgentCapabilityTokenHeader(
  headerValue: string | undefined,
): { readonly ok: true; readonly token: ReyBeamAgentCapabilityToken } | { readonly ok: false; readonly refusal: ReyBeamGatewayRefusal } {
  if (!headerValue || headerValue.trim().length === 0) {
    return { ok: false, refusal: refuse('CAPABILITY_REQUIRED', 'x-reybeam-agent-capability header is required') };
  }
  try {
    const json = JSON.parse(Buffer.from(headerValue.trim(), 'base64url').toString('utf8')) as unknown;
    return parseReyBeamAgentCapabilityToken(json);
  } catch {
    return { ok: false, refusal: refuse('CAPABILITY_MALFORMED', 'agent-capability token is not valid base64url JSON') };
  }
}

export function verifyReyBeamAgentCapabilityToken(input: {
  readonly token: ReyBeamAgentCapabilityToken;
  readonly signingSecretUtf8: string;
  readonly now: UtcInstant;
  readonly revokedTokenIds: ReadonlySet<string>;
  readonly expectedIdentityId: string;
  readonly expectedDeviceId: string;
  readonly requestedAction: ReyBeamGatewayAction;
}): { readonly ok: true } | { readonly ok: false; readonly refusal: ReyBeamGatewayRefusal } {
  if (input.revokedTokenIds.has(input.token.tokenId)) {
    return { ok: false, refusal: refuse('CAPABILITY_REVOKED', 'agent-capability token has been revoked') };
  }
  if (isExpired(input.token.expiresAt, input.now)) {
    return { ok: false, refusal: refuse('CAPABILITY_EXPIRED', 'agent-capability token has expired') };
  }
  const payload = capabilityPayload({
    version: input.token.version,
    tokenId: input.token.tokenId,
    identityId: input.token.identityId,
    deviceId: input.token.deviceId,
    agentId: input.token.agentId,
    allowedActions: input.token.allowedActions,
    issuedAt: input.token.issuedAt,
    expiresAt: input.token.expiresAt,
  });
  if (!reyBeamGatewayVerifyHmac(input.signingSecretUtf8, payload, input.token.signatureHex)) {
    return { ok: false, refusal: refuse('CAPABILITY_SIGNATURE_INVALID', 'agent-capability token signature is invalid') };
  }
  if (input.token.identityId !== input.expectedIdentityId || input.token.deviceId !== input.expectedDeviceId) {
    return { ok: false, refusal: refuse('CAPABILITY_SUBJECT_MISMATCH', 'agent-capability token does not match authenticated identity') };
  }
  if (!input.token.allowedActions.includes(input.requestedAction)) {
    return { ok: false, refusal: refuse('CAPABILITY_ACTION_DENIED', 'requested action is not permitted by agent-capability token') };
  }
  return { ok: true };
}

export function encodeReyBeamAgentCapabilityTokenForHeader(token: ReyBeamAgentCapabilityToken): string {
  return Buffer.from(JSON.stringify(token), 'utf8').toString('base64url');
}

/** Test helper: mint a token with a fresh random agent id. */
export function issueReyBeamAgentCapabilityTokenForTests(
  input: Omit<Parameters<typeof issueReyBeamAgentCapabilityToken>[0], 'agentId'> & { readonly agentId?: string },
): ReyBeamAgentCapabilityToken {
  return issueReyBeamAgentCapabilityToken({
    ...input,
    agentId: input.agentId ?? `rbag_${randomUUID().replaceAll('-', '').slice(0, 16)}`,
  });
}