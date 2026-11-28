/**
 * Simulated USD 100,000 institutional liability for SFF3-017 acceptance.
 */

import { asUtcInstant } from '../../../../domain/src/time.ts';
import type { InstitutionAccountRef } from '../types.ts';
import { SIM_BANK_SOUTH_ID } from '../simulator/fixtures.ts';

export const SIM_INSTITUTIONAL_LIABILITY_REF = 'liability:sim:usd:inst-treasury-100k' as const;
export const SIM_INSTITUTIONAL_LIABILITY_ACCOUNT_ID = 'acct-inst-liability-usd' as const;
export const SIM_USD_LIABILITY_MINOR_UNITS = 10_000_000n as const;

export const SIM_PROGRAMMABLE_DEPOSIT_POLICY_VERSION = 'atlas.pdc.policy.sim.v1' as const;
export const SIM_PRIMARY_HOLDER_ID = 'holder:sim:institution-treasury-desk' as const;
export const SIM_SECONDARY_HOLDER_ID = 'holder:sim:institution-custody-desk' as const;
export const SIM_APPROVED_BENEFICIARY = 'beneficiary:sim:vendor-settlement-a' as const;

export const SIM_LIABILITY_VERIFIED_AT = asUtcInstant('2026-11-28T12:00:00.000Z');
export const SIM_CONDITIONAL_PAYMENT_EXECUTE_AT = asUtcInstant('2026-11-29T15:00:00.000Z');

export function simInstitutionalLiabilityAccountRef(): InstitutionAccountRef {
  return Object.freeze({
    institutionId: SIM_BANK_SOUTH_ID,
    accountId: SIM_INSTITUTIONAL_LIABILITY_ACCOUNT_ID,
    currency: 'USD',
  });
}