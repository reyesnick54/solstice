import type { NexusNegotiationTurn, ProductiveCapacityOfferV1 } from './types.ts';
import { productiveCapacityCommitment } from './crypto.ts';

export type NexusAgentNegotiationEngine = {
  readonly propose: (input: {
    readonly correlationId: string;
    readonly offer: ProductiveCapacityOfferV1;
    readonly principalRef: string;
    readonly counterpartyRef: string;
    readonly priceMinor: string;
    readonly nowUtc: string;
  }) => NexusNegotiationTurn;
  readonly counter: (input: {
    readonly correlationId: string;
    readonly prior: NexusNegotiationTurn;
    readonly priceMinor: string;
    readonly nowUtc: string;
  }) => NexusNegotiationTurn;
};

export function createNexusAgentNegotiationEngine(): NexusAgentNegotiationEngine {
  return Object.freeze({
    propose(input) {
      return negotiationTurn({
        correlationId: input.correlationId,
        kind: 'OFFER',
        offerRef: input.offer.offerId,
        principalRef: input.principalRef,
        counterpartyRef: input.counterpartyRef,
        termsDigest: termsDigest(input.offer.offerId, input.priceMinor, input.offer.commercialPrice.currency),
        nowUtc: input.nowUtc,
      });
    },
    counter(input) {
      return negotiationTurn({
        correlationId: input.correlationId,
        kind: 'COUNTER',
        offerRef: input.prior.offerRef,
        principalRef: input.prior.counterpartyRef,
        counterpartyRef: input.prior.principalRef,
        termsDigest: productiveCapacityCommitment({
          kind: 'NEGOTIATION_COUNTER',
          priorTurn: input.prior.turnId,
          priceMinor: input.priceMinor,
        }),
        nowUtc: input.nowUtc,
      });
    },
  });
}

function negotiationTurn(input: {
  correlationId: string;
  kind: NexusNegotiationTurn['kind'];
  offerRef: string;
  principalRef: string;
  counterpartyRef: string;
  termsDigest: string;
  nowUtc: string;
}): NexusNegotiationTurn {
  return Object.freeze({
    turnId: productiveCapacityCommitment({
      kind: 'NEGOTIATION_TURN',
      correlationId: input.correlationId,
      at: input.nowUtc,
    }).slice(0, 32),
    correlationId: input.correlationId,
    kind: input.kind,
    offerRef: input.offerRef,
    principalRef: input.principalRef,
    counterpartyRef: input.counterpartyRef,
    termsDigest: input.termsDigest,
    createdAt: input.nowUtc,
  });
}

function termsDigest(offerId: string, priceMinor: string, currency: string): string {
  return productiveCapacityCommitment({
    kind: 'NEGOTIATION_TERMS',
    offerId,
    priceMinor,
    currency,
  });
}