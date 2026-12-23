import { randomBytes } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';
import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../../codec/hash.ts';

export const VERIFIER_SESSION_DOMAIN = 'sunrey/civic/verifier_session/v1' as const;

export type VerifierApiSession = Readonly<{
  readonly epochId: string;
  readonly epochPseudonym: string;
  readonly bearer: string;
  readonly serverNonce: string;
  readonly expiresAtUtc: UtcInstant;
}>;

export function newVerifierServerNonce(): string {
  return randomBytes(16).toString('hex');
}

/** Short-lived epoch-scoped bearer derived from participation epoch pseudonym (P9.5). */
export function deriveVerifierSessionBearer(input: {
  readonly epochPseudonym: string;
  readonly epochId: string;
  readonly serverNonce: string;
}): string {
  return civicDomainDigest(
    VERIFIER_SESSION_DOMAIN,
    Buffer.concat([
      encodeString(input.epochPseudonym),
      encodeString(input.epochId),
      encodeString(input.serverNonce),
    ]),
  );
}

export function parseVerifierSessionAuthorization(header: string | undefined): string | null {
  if (!header) {
    return null;
  }
  const trimmed = header.trim();
  const prefix = 'VerifierSession ';
  if (!trimmed.startsWith(prefix)) {
    return null;
  }
  const bearer = trimmed.slice(prefix.length).trim();
  return bearer.length > 0 ? bearer : null;
}