/**
 * Institution-facing API authentication (sandbox tokens only).
 */

import { ATLAS_SANDBOX_TOKEN_PREFIX } from './constants.ts';

export type InstitutionAuthContext = {
  readonly institutionId: string;
  readonly tokenHint: string;
};

export function parseInstitutionSandboxAuthorization(
  authorizationHeader: string | undefined,
  expectedInstitutionId: string,
  tokenForInstitution: (institutionId: string) => string | undefined,
): InstitutionAuthContext | null {
  if (!authorizationHeader?.startsWith('Bearer ')) {
    return null;
  }
  const token = authorizationHeader.slice('Bearer '.length).trim();
  const prefix = `${ATLAS_SANDBOX_TOKEN_PREFIX}|`;
  if (!token.startsWith(prefix)) {
    return null;
  }
  const parts = token.slice(prefix.length).split('|');
  const institutionId = parts[0];
  if (!institutionId || institutionId !== expectedInstitutionId) {
    return null;
  }
  const expected = tokenForInstitution(institutionId);
  if (!expected || expected !== token) {
    return null;
  }
  return Object.freeze({
    institutionId,
    tokenHint: token.slice(0, 24),
  });
}

export function sandboxTokenForInstitution(institutionId: string): string {
  return `${ATLAS_SANDBOX_TOKEN_PREFIX}|${institutionId}|simulation-only`;
}