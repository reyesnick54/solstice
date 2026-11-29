import type { CapacityDiscoveryQuery, ProductiveCapacityOfferV1 } from './types.ts';
import type { createProductiveCapacityDiscoveryEngine } from './discovery-engine.ts';
import type { ProductiveCapacityReservationEngine } from './reservation-engine.ts';
import { signOfferPayload } from './reservation-engine.ts';

export type ProductiveCapacityProviderSdk = {
  readonly publishOffer: (
    draft: Omit<ProductiveCapacityOfferV1, 'signature' | 'offerStatus' | 'schema'>,
  ) => ProductiveCapacityOfferV1;
  readonly discover: (query: CapacityDiscoveryQuery) => readonly ProductiveCapacityOfferV1[];
  readonly reserve: ProductiveCapacityReservationEngine['requestReservation'];
};

export function createProductiveCapacityProviderSdk(input: {
  readonly discovery: ReturnType<typeof createProductiveCapacityDiscoveryEngine>;
  readonly reservationEngine: ProductiveCapacityReservationEngine;
  readonly signingSecretUtf8: string;
}): ProductiveCapacityProviderSdk {
  return Object.freeze({
    publishOffer(draft) {
      const unsigned: ProductiveCapacityOfferV1 = Object.freeze({
        ...draft,
        schema: 'sunrey.sff3.productive-capacity-offer.v1',
        offerStatus: 'ACTIVE',
        signature: '',
      });
      const signature = signOfferPayload(input.signingSecretUtf8, unsigned);
      const signed = Object.freeze({ ...unsigned, signature });
      const registered = input.reservationEngine.registerOffer(signed);
      if (!registered.ok) {
        throw new Error(registered.message);
      }
      return signed;
    },
    discover(query) {
      return input.discovery.discover(query);
    },
    reserve(request) {
      return input.reservationEngine.requestReservation(request);
    },
  });
}