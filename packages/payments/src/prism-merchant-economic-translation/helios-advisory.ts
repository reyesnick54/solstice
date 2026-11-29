import type { MerchantEconomicOffer, MerchantRegistryEntry } from './types.ts';

export type HeliosMetlIntelligencePort = {
  readonly discoverOffers: (input: {
    readonly merchants: readonly MerchantRegistryEntry[];
    readonly category?: string;
  }) => readonly MerchantEconomicOffer[];
  readonly comparePaymentRoutes: (input: {
    readonly routes: readonly string[];
    readonly amountMinor: bigint;
    readonly currency: string;
  }) => readonly { readonly routeRef: string; readonly estimatedFeeMinor: bigint; readonly rank: number }[];
  readonly recommendAccessEntitlement: (input: {
    readonly entitlementRef: string;
    readonly offerId: string;
  }) => { readonly recommended: boolean; readonly rationale: string };
  readonly detectCommercialAnomaly: (input: {
    readonly merchantId: string;
    readonly offerPriceMinor: bigint;
    readonly peerMedianMinor: bigint;
  }) => readonly string[];
};

export type HeliosMetlAdvisory = {
  readonly advisoryId: string;
  readonly mayAuthorizePurchase: false;
  readonly offerRankings: readonly { readonly offerId: string; readonly scoreBps: number }[];
  readonly routeComparisons: readonly { readonly routeRef: string; readonly estimatedFeeMinor: bigint }[];
  readonly entitlementRecommendation: string | null;
  readonly anomalyFlags: readonly string[];
};

export function createSimulationHeliosMetlPort(registry: {
  listOffersForMerchant: (merchantId: string) => readonly MerchantEconomicOffer[];
}): HeliosMetlIntelligencePort {
  return Object.freeze({
    discoverOffers: (input) => {
      const out: MerchantEconomicOffer[] = [];
      for (const merchant of input.merchants) {
        if (input.category && merchant.merchantCategory !== input.category) {
          continue;
        }
        out.push(...registry.listOffersForMerchant(merchant.merchantId));
      }
      return Object.freeze(out);
    },
    comparePaymentRoutes: (input) => {
      const ranked = input.routes.map((routeRef, index) =>
        Object.freeze({
          routeRef,
          estimatedFeeMinor: input.amountMinor / 200n + BigInt(index) * 50n,
          rank: index + 1,
        }),
      );
      return Object.freeze(ranked.sort((a, b) => Number(a.estimatedFeeMinor - b.estimatedFeeMinor)));
    },
    recommendAccessEntitlement: (input) =>
      Object.freeze({
        recommended: input.entitlementRef.length > 0,
        rationale: `entitlement ${input.entitlementRef} may offset offer ${input.offerId} when independently funded`,
      }),
    detectCommercialAnomaly: (input) => {
      if (input.peerMedianMinor > 0n && input.offerPriceMinor > input.peerMedianMinor * 2n) {
        return Object.freeze(['offer_price_above_peer_median']);
      }
      return Object.freeze([]);
    },
  });
}

export function buildHeliosMetlAdvisory(input: {
  readonly port: HeliosMetlIntelligencePort;
  readonly merchants: readonly MerchantRegistryEntry[];
  readonly offers: readonly MerchantEconomicOffer[];
  readonly routes: readonly string[];
  readonly amountMinor: bigint;
  readonly currency: string;
  readonly entitlementRef: string | null;
}): HeliosMetlAdvisory {
  const discovered = input.port.discoverOffers({ merchants: input.merchants });
  const offerRankings = Object.freeze(
    discovered.map((offer, index) =>
      Object.freeze({ offerId: offer.offerId, scoreBps: 10_000 - index * 500 }),
    ),
  );
  const routeComparisons = input.port.comparePaymentRoutes({
    routes: input.routes,
    amountMinor: input.amountMinor,
    currency: input.currency,
  });
  const entitlementRecommendation =
    input.entitlementRef === null
      ? null
      : input.port.recommendAccessEntitlement({
          entitlementRef: input.entitlementRef,
          offerId: input.offers[0]?.offerId ?? 'unknown',
        }).rationale;
  const anomalyFlags = input.offers.flatMap((offer) =>
    input.port.detectCommercialAnomaly({
      merchantId: offer.merchantId,
      offerPriceMinor: offer.purchasePriceMinor,
      peerMedianMinor: input.amountMinor,
    }),
  );
  return Object.freeze({
    advisoryId: `helios-metl:${input.amountMinor.toString()}:${input.currency}`,
    mayAuthorizePurchase: false,
    offerRankings,
    routeComparisons,
    entitlementRecommendation,
    anomalyFlags: Object.freeze(anomalyFlags),
  });
}