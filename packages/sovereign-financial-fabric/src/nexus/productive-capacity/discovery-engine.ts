import type { CapacityDiscoveryQuery, ProductiveCapacityOfferV1 } from './types.ts';
import { normalizeOfferForComparison } from './normalization.ts';
import { RESERVABLE_SUPPLY_TIERS } from './taxonomy.ts';

export type ProductiveCapacityDiscoveryEngine = {
  readonly registerOffer: (offer: ProductiveCapacityOfferV1) => void;
  readonly withdrawOffer: (offerId: string) => void;
  readonly discover: (query: CapacityDiscoveryQuery) => readonly ProductiveCapacityOfferV1[];
  readonly discoverNormalized: (query: CapacityDiscoveryQuery) => ReturnType<typeof normalizeOfferForComparison>[];
};

export function createProductiveCapacityDiscoveryEngine(): ProductiveCapacityDiscoveryEngine {
  const offers = new Map<string, ProductiveCapacityOfferV1>();

  return Object.freeze({
    registerOffer(offer) {
      offers.set(offer.offerId, offer);
    },
    withdrawOffer(offerId) {
      const current = offers.get(offerId);
      if (current) {
        offers.set(
          offerId,
          Object.freeze({
            ...current,
            offerStatus: 'WITHDRAWN',
          }),
        );
      }
    },
    discover(query) {
      const eligible = [...offers.values()].filter((offer) => matchesQuery(offer, query));
      return Object.freeze(sortOffers(eligible, query));
    },
    discoverNormalized(query) {
      return this.discover(query).map((offer) => normalizeOfferForComparison(offer));
    },
  });
}

function matchesQuery(offer: ProductiveCapacityOfferV1, query: CapacityDiscoveryQuery): boolean {
  if (offer.offerStatus !== 'ACTIVE') {
    return false;
  }
  if (offer.quoteExpiresAt <= query.nowUtc) {
    return false;
  }
  if (!RESERVABLE_SUPPLY_TIERS.includes(offer.supplyTier)) {
    return false;
  }
  if (query.resourceClassification && offer.resourceClassification !== query.resourceClassification) {
    return false;
  }
  if (query.jurisdiction) {
    const hits = offer.applicableRestrictions.some((r) =>
      r.toLowerCase().includes(query.jurisdiction!.toLowerCase()),
    );
    if (!hits && offer.applicableRestrictions.length > 0) {
      return false;
    }
  }
  if (query.minQuantity) {
    if (BigInt(offer.availableQuantity) < BigInt(query.minQuantity)) {
      return false;
    }
  }
  if (query.maxPriceMinor && query.currency) {
    if (
      offer.commercialPrice.currency !== query.currency ||
      BigInt(offer.commercialPrice.amountMinor) > BigInt(query.maxPriceMinor)
    ) {
      return false;
    }
  }
  if (query.serviceLocation && offer.serviceLocation) {
    if (!offer.serviceLocation.toLowerCase().includes(query.serviceLocation.toLowerCase())) {
      return false;
    }
  }
  if (!windowsOverlap(offer.availabilityWindowStart, offer.availabilityWindowEnd, query.windowStart, query.windowEnd)) {
    return false;
  }
  if (query.providerCredentialRef && offer.authorizedOperatorRef !== query.providerCredentialRef) {
    return false;
  }
  if (query.deliveryRequirements) {
    if (!offer.deliveryConditions.toLowerCase().includes(query.deliveryRequirements.toLowerCase())) {
      return false;
    }
  }
  if (query.securityQualification) {
    if (!offer.performanceRequirements.toLowerCase().includes(query.securityQualification.toLowerCase())) {
      return false;
    }
  }
  return true;
}

function windowsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && aEnd > bStart;
}

function sortOffers(
  offers: ProductiveCapacityOfferV1[],
  query: CapacityDiscoveryQuery,
): ProductiveCapacityOfferV1[] {
  const mode = query.sortMode ?? 'LOWEST_QUALIFIED_COST';
  const sorted = [...offers];
  sorted.sort((a, b) => compareForSort(a, b, mode));
  return sorted;
}

function compareForSort(
  a: ProductiveCapacityOfferV1,
  b: ProductiveCapacityOfferV1,
  mode: NonNullable<CapacityDiscoveryQuery['sortMode']>,
): number {
  switch (mode) {
    case 'EARLIEST_AVAILABILITY':
      return a.availabilityWindowStart.localeCompare(b.availabilityWindowStart);
    case 'LOWEST_QUALIFIED_COST':
      return BigInt(a.commercialPrice.amountMinor) < BigInt(b.commercialPrice.amountMinor) ? -1 : 1;
    case 'HIGHEST_RELIABILITY':
      return normalizeOfferForComparison(b).reliabilityScore - normalizeOfferForComparison(a).reliabilityScore;
    case 'PERFORMANCE_MATCH':
      return a.performanceFingerprint.profileId.localeCompare(b.performanceFingerprint.profileId);
    default:
      return a.offerId.localeCompare(b.offerId);
  }
}