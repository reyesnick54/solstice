import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Privacy-preserving discovery — no public enumerable registry.
 */
export const FORBIDDEN_DISCOVERY_PROBE_FIELDS = Object.freeze([
  'phoneNumberHash',
  'emailHash',
  'governmentIdHash',
  'nationalIdHash',
]);

export type DiscoveryInvitationToken = {
  readonly tokenId: string;
  readonly issuerIdentityId: string;
  readonly inviteeCommunicationIdHint: string;
  readonly expiresAt: string;
  readonly proofMultibase: string;
};

export function createInvitationDiscoveryToken(input: {
  readonly issuerIdentityId: string;
  readonly inviteeCommunicationIdHint: string;
  readonly expiresAt: string;
  readonly signingSecretUtf8: string;
}): DiscoveryInvitationToken {
  const tokenId = `inv_${createHmac('sha256', input.signingSecretUtf8)
    .update(input.issuerIdentityId)
    .digest('hex')
    .slice(0, 12)}`;
  const proofMultibase = `z${createHmac('sha256', input.signingSecretUtf8)
    .update([tokenId, input.inviteeCommunicationIdHint, input.expiresAt].join('|'))
    .digest('base64url')}`;
  return Object.freeze({
    tokenId,
    issuerIdentityId: input.issuerIdentityId,
    inviteeCommunicationIdHint: input.inviteeCommunicationIdHint,
    expiresAt: input.expiresAt,
    proofMultibase,
  });
}

export function verifyInvitationDiscoveryToken(
  token: DiscoveryInvitationToken,
  signingSecretUtf8: string,
  nowIso: string,
): boolean {
  if (token.expiresAt <= nowIso) {
    return false;
  }
  const expected = `z${createHmac('sha256', signingSecretUtf8)
    .update([token.tokenId, token.inviteeCommunicationIdHint, token.expiresAt].join('|'))
    .digest('base64url')}`;
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(token.proofMultibase));
  } catch {
    return false;
  }
}

export function rejectDirectoryEnumerationProbe(query: Record<string, string>): {
  readonly allowed: false;
  readonly code: 'DIRECTORY_ENUMERATION';
} | { readonly allowed: true } {
  for (const forbidden of FORBIDDEN_DISCOVERY_PROBE_FIELDS) {
    if (forbidden in query) {
      return { allowed: false, code: 'DIRECTORY_ENUMERATION' };
    }
  }
  if ('offset' in query && !('invitationToken' in query) && !('organizationDirectoryRef' in query)) {
    return { allowed: false, code: 'DIRECTORY_ENUMERATION' };
  }
  return { allowed: true };
}

export function rotatePseudonymousCommunicationId(currentId: string, rotationEpoch: number): string {
  return `comm_${createHmac('sha256', 'sei-rotation-seed-simulation')
    .update(`${currentId}:${rotationEpoch}`)
    .digest('hex')
    .slice(0, 24)}`;
}