import type { NormalizedOfferComparison, ProductiveCapacityOfferV1 } from './types.ts';
import { productiveCapacityDomainHash } from './crypto.ts';

/**
 * Normalize offers for like-for-like comparison. Different GPU models, energy classes,
 * or manufacturing profiles never collapse into a single nominal unit bucket.
 */
export function normalizeOfferForComparison(offer: ProductiveCapacityOfferV1): NormalizedOfferComparison {
  const unitPriceMinor = divideMinor(offer.commercialPrice.amountMinor, offer.availableQuantity);
  const comparableUnit = `${offer.unitOfCapacity}::${comparisonFingerprintDigest(offer)}`;
  return Object.freeze({
    offerId: offer.offerId,
    comparableUnit,
    normalizedQuantity: offer.availableQuantity,
    fingerprint: offer.performanceFingerprint,
    unitPriceMinor,
    currency: offer.commercialPrice.currency,
    reliabilityScore: reliabilityFromEvidence(offer),
    earliestStart: offer.availabilityWindowStart,
  });
}

export function offersComparable(a: ProductiveCapacityOfferV1, b: ProductiveCapacityOfferV1): boolean {
  if (a.resourceClassification !== b.resourceClassification) {
    return false;
  }
  if (a.unitOfCapacity !== b.unitOfCapacity) {
    return false;
  }
  return comparisonFingerprintDigest(a) === comparisonFingerprintDigest(b);
}

function comparisonFingerprintDigest(offer: ProductiveCapacityOfferV1): string {
  return productiveCapacityDomainHash({
    kind: 'COMPARISON_FINGERPRINT',
    resourceClassification: offer.resourceClassification,
    unit: offer.unitOfCapacity,
    profileId: offer.performanceFingerprint.profileId,
    hardwareModel: offer.performanceFingerprint.hardwareModel ?? null,
    energyDeliveryClass: offer.performanceFingerprint.energyDeliveryClass ?? null,
    manufacturingProcessId: offer.performanceFingerprint.manufacturingProcessId ?? null,
  });
}

function divideMinor(totalMinor: string, quantity: string): string {
  const total = BigInt(totalMinor);
  const qty = BigInt(quantity);
  if (qty === 0n) {
    return '0';
  }
  return (total / qty).toString();
}

function reliabilityFromEvidence(offer: ProductiveCapacityOfferV1): number {
  const base = offer.verificationEvidence.length >= 2 ? 80 : 50;
  const telemetry = offer.telemetryEvidenceIds.length > 0 ? 5 : 0;
  const tierBonus = offer.supplyTier === 'INDEPENDENTLY_VERIFIED' ? 10 : 0;
  return Math.min(100, base + telemetry + tierBonus);
}