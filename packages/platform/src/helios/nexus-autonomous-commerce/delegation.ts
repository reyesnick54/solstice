import type { CommercialMandate } from './types.ts';
import { delegationCannotExpandAuthority } from './mandates.ts';

export type DelegationGrant = {
  readonly parentAgentRef: string;
  readonly childAgentRef: string;
  readonly explicitlyAuthorized: boolean;
  readonly childSpendingLimitMinor: bigint;
};

export function validateDelegationGrant(
  parentMandate: CommercialMandate,
  grant: DelegationGrant,
): { readonly ok: true } | { readonly ok: false; readonly code: string } {
  if (!grant.explicitlyAuthorized) {
    return { ok: false, code: 'DELEGATION_NOT_AUTHORIZED' };
  }
  if (!delegationCannotExpandAuthority({ parentMandate, childLimitMinor: grant.childSpendingLimitMinor })) {
    return { ok: false, code: 'DELEGATION_EXCEEDS_PARENT_MANDATE' };
  }
  return { ok: true };
}