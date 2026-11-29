import { canonicalEconomicTermsCommitment } from '../proof-of-economic-intent/economic-terms.ts';
import { peiHidingPayloadCommitment } from '../proof-of-economic-intent/crypto.ts';
import type { CanonicalEconomicTerms } from '../proof-of-economic-intent/types.ts';
import type { CommercialQuote, ScoredCommercialOffer } from './types.ts';

export function commercialOfferToEconomicTerms(offer: ScoredCommercialOffer, deadline: string): CanonicalEconomicTerms {
  return Object.freeze({
    actionType: 'COMMERCIAL_SERVICE_PURCHASE',
    sourceAccountRef: 'account:institutional-operating',
    destinationAccountRef: `account:${offer.quote.providerAgentRef}`,
    currency: offer.quote.currency,
    amountMinor: offer.quote.priceMinor.toString(),
    maximumFeesMinor: '0',
    minimumProceedsMinor: '0',
    maximumSlippageBps: '0',
    transactionPurpose: 'GPU compute capacity procurement',
    deliveryConditions: offer.quote.deliverySchedule,
    quoteRef: offer.quote.quoteId,
    settlementRouteConstraints: 'SIMULATION_ONLY',
    executionDeadline: deadline,
  });
}

export function buildSignedOfferPeiMaterial(input: {
  readonly offer: ScoredCommercialOffer;
  readonly economicMessageRef: string;
  readonly terms: CanonicalEconomicTerms;
  readonly hidingSalt: string;
}): { readonly payloadCommitment: string; readonly termsCommitment: string } {
  const termsCommitment = canonicalEconomicTermsCommitment(input.terms);
  const payloadUtf8 = JSON.stringify({
    quoteId: input.offer.quote.quoteId,
    priceMinor: input.offer.quote.priceMinor.toString(),
    provider: input.offer.quote.providerAgentRef,
  });
  const payloadCommitment = peiHidingPayloadCommitment(input.hidingSalt, payloadUtf8);
  return Object.freeze({
    payloadCommitment,
    termsCommitment,
  });
}