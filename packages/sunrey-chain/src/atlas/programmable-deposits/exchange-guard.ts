/**
 * Institutional deposit claims must never become unauthorized exchange listings.
 */

import { evaluateDepositMintGuard } from '../../closed-native-economy/deposit-guards.ts';
import type { InstitutionalDepositClaim } from './types.ts';

export type ExchangeListingGuardDecision = {
  readonly listable: false;
  readonly reasonCodes: readonly string[];
};

export function refuseProgrammableDepositExchangeListing(claim: InstitutionalDepositClaim): ExchangeListingGuardDecision {
  const mintGuard = evaluateDepositMintGuard({
    source: 'FIAT_DEPOSIT',
    nativeAssetId: 'SUNREY_COIN',
    confirmationId: claim.claimId,
  });
  return Object.freeze({
    listable: false,
    reasonCodes: Object.freeze([
      'PDC_EXCHANGE_LISTING_FORBIDDEN',
      'INSTITUTIONAL_DEPOSIT_CLAIM_NOT_TRADABLE',
      'CLOSED_NATIVE_LISTING_DENIED',
      ...mintGuard.reasonCodes,
    ]),
  });
}