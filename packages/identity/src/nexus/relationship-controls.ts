import type { UtcInstant } from '../../../domain/src/time.ts';

export type SeiCredentialRelationship = {
  readonly relationshipId: string;
  readonly holderIdentityId: string;
  readonly issuerRef: string;
  readonly delegationPermitted: boolean;
  readonly transferPermitted: boolean;
  readonly impersonationGuard: 'STRICT_BINDING';
};

export function evaluateCredentialDelegation(input: {
  readonly relationship: SeiCredentialRelationship;
  readonly requestedDelegateIdentityId: string;
  readonly now: UtcInstant;
  readonly credentialExpiresAt: UtcInstant;
}):
  | { readonly allowed: true }
  | { readonly allowed: false; readonly code: 'UNAUTHORIZED_DELEGATION' | 'UNAUTHORIZED_TRANSFER' | 'IMPERSONATION' } {
  if (input.requestedDelegateIdentityId !== input.relationship.holderIdentityId) {
    if (!input.relationship.delegationPermitted) {
      return { allowed: false, code: 'UNAUTHORIZED_DELEGATION' };
    }
    if (input.relationship.impersonationGuard === 'STRICT_BINDING') {
      return { allowed: false, code: 'IMPERSONATION' };
    }
  }
  if (input.now >= input.credentialExpiresAt) {
    return { allowed: false, code: 'UNAUTHORIZED_TRANSFER' };
  }
  return { allowed: true };
}