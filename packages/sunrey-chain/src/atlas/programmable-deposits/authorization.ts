/**
 * Institution-presented authorization credentials are verified by an injected port.
 * SunRey Chain does not issue Execution Authority or import the permissions package.
 */

import { PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS } from './constants.ts';

export type InstitutionalAuthorizationCredential = {
  readonly credentialId: string;
  readonly actionType: (typeof PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS)[keyof typeof PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS];
  readonly accountId: string;
  readonly intentId: string;
  readonly idempotencyKey: string;
  readonly signature: string;
  readonly issuedAtUtc: string;
  readonly expiresAtUtc: string;
};

export type InstitutionalAuthorizationVerifier = {
  verify(
    credential: InstitutionalAuthorizationCredential,
    scope: {
      readonly actionType: InstitutionalAuthorizationCredential['actionType'];
      readonly accountId: string;
      readonly intentId: string;
    },
    nowUtc: string,
  ):
    | { readonly ok: true }
    | { readonly ok: false; readonly code: 'PDC_EXECUTION_AUTHORITY_MISSING' | 'PDC_EXECUTION_AUTHORITY_INVALID'; readonly message: string };
};

export function simulationInstitutionalAuthorizationVerifier(): InstitutionalAuthorizationVerifier {
  return {
    verify(credential, scope, nowUtc) {
      if (!credential?.signature) {
        return {
          ok: false,
          code: 'PDC_EXECUTION_AUTHORITY_MISSING',
          message: 'bank-authorized claim mutation requires an institutional authorization credential',
        };
      }
      if (
        credential.actionType !== scope.actionType ||
        credential.accountId !== scope.accountId ||
        credential.intentId !== scope.intentId
      ) {
        return {
          ok: false,
          code: 'PDC_EXECUTION_AUTHORITY_INVALID',
          message: 'institutional authorization credential scope mismatch',
        };
      }
      if (Date.parse(nowUtc) > Date.parse(credential.expiresAtUtc)) {
        return {
          ok: false,
          code: 'PDC_EXECUTION_AUTHORITY_INVALID',
          message: 'institutional authorization credential has expired',
        };
      }
      return { ok: true };
    },
  };
}

export function requireInstitutionalAuthorization(
  verifier: InstitutionalAuthorizationVerifier | undefined,
  credential: InstitutionalAuthorizationCredential | null | undefined,
  scope: {
    readonly actionType: InstitutionalAuthorizationCredential['actionType'];
    readonly accountId: string;
    readonly intentId: string;
  },
  nowUtc: string,
):
  | { readonly ok: true }
  | { readonly ok: false; readonly code: 'PDC_EXECUTION_AUTHORITY_MISSING' | 'PDC_EXECUTION_AUTHORITY_INVALID'; readonly message: string } {
  if (!verifier) {
    return {
      ok: false,
      code: 'PDC_EXECUTION_AUTHORITY_MISSING',
      message: 'institutional authorization verifier is not configured',
    };
  }
  if (!credential) {
    return {
      ok: false,
      code: 'PDC_EXECUTION_AUTHORITY_MISSING',
      message: 'bank-authorized claim mutation requires an institutional authorization credential',
    };
  }
  return verifier.verify(credential, scope, nowUtc);
}