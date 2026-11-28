import { commitCanonical } from '../../hash.ts';

import { ATLAS_ACCOUNT_SCOPE_DOMAIN, ATLAS_POLICY_DOMAIN } from './constants.ts';
import { accountScopeRefCommitment } from './account-state.ts';

export function commitAuthorizedAccountScope(
  institutionId: string,
  authorizedAccountRefs: readonly string[],
): string {
  const commitments = [...authorizedAccountRefs]
    .map((ref) => accountScopeRefCommitment(ref, institutionId))
    .sort();
  return commitCanonical({
    domain: ATLAS_ACCOUNT_SCOPE_DOMAIN,
    institutionId,
    accountScopeRefs: commitments,
  });
}

export function commitInstitutionalPolicy(policyVersion: string, policyBody: unknown): string {
  return commitCanonical({
    domain: ATLAS_POLICY_DOMAIN,
    policyVersion,
    policyBody,
  });
}

export function scopeContainsAccount(
  institutionId: string,
  authorizedAccountRefs: readonly string[],
  accountScopeRef: string,
): boolean {
  const candidate = accountScopeRefCommitment(accountScopeRef, institutionId);
  return authorizedAccountRefs.some(
    (ref) => accountScopeRefCommitment(ref, institutionId) === candidate,
  );
}