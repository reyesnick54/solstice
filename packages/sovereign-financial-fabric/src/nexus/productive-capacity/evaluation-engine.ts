import type { CapacityDiscoveryQuery, EconomicCapacityEvaluation, ProductiveCapacityOfferV1 } from './types.ts';
import { RESERVABLE_SUPPLY_TIERS } from './taxonomy.ts';

export type EconomicCapacityEvaluationEngine = {
  evaluate(offer: ProductiveCapacityOfferV1, query: CapacityDiscoveryQuery): EconomicCapacityEvaluation;
};

export function createEconomicCapacityEvaluationEngine(): EconomicCapacityEvaluationEngine {
  return Object.freeze({
    evaluate(offer, query) {
      const reasons: string[] = [];
      let qualified = true;

      const verifiedAvailability =
        RESERVABLE_SUPPLY_TIERS.includes(offer.supplyTier) &&
        offer.verificationEvidence.length > 0 &&
        BigInt(offer.availableQuantity) > 0n;
      if (!verifiedAvailability) {
        qualified = false;
        reasons.push('UNVERIFIED_OR_ZERO_SUPPLY');
      }

      const deliveryScheduleFit =
        offer.availabilityWindowStart <= query.windowStart && offer.availabilityWindowEnd >= query.windowEnd;
      if (!deliveryScheduleFit) {
        qualified = false;
        reasons.push('DELIVERY_WINDOW_MISMATCH');
      }

      const evidenceAssurance = evidenceStrength(offer);
      if (evidenceAssurance === 'WEAK') {
        qualified = false;
        reasons.push('WEAK_EVIDENCE');
      }

      const contractualRisk = restrictionRisk(offer);
      const settlementConditionsMet = offer.applicableRestrictions.every((r) => !r.startsWith('BLOCK_SETTLEMENT'));
      if (!settlementConditionsMet) {
        qualified = false;
        reasons.push('SETTLEMENT_BLOCKED');
      }

      return Object.freeze({
        offerId: offer.offerId,
        verifiedAvailability,
        commercialCostMinor: offer.commercialPrice.amountMinor,
        currency: offer.commercialPrice.currency,
        expectedPerformanceScore: performanceScore(offer),
        providerReliability: reliabilityScore(offer),
        deliveryScheduleFit,
        restrictionFlags: Object.freeze([...offer.applicableRestrictions]),
        contractualRisk,
        evidenceAssurance,
        settlementConditionsMet,
        qualified,
        reasons: Object.freeze(reasons),
      });
    },
  });
}

function evidenceStrength(offer: ProductiveCapacityOfferV1): EconomicCapacityEvaluation['evidenceAssurance'] {
  if (offer.verificationEvidence.length >= 2 && offer.supplyTier === 'INDEPENDENTLY_VERIFIED') {
    return 'STRONG';
  }
  if (offer.verificationEvidence.length >= 1) {
    return 'ADEQUATE';
  }
  return 'WEAK';
}

function restrictionRisk(offer: ProductiveCapacityOfferV1): EconomicCapacityEvaluation['contractualRisk'] {
  if (offer.applicableRestrictions.some((r) => r.startsWith('HIGH_RISK'))) {
    return 'HIGH';
  }
  if (offer.applicableRestrictions.length > 2) {
    return 'MEDIUM';
  }
  return 'LOW';
}

function performanceScore(offer: ProductiveCapacityOfferV1): number {
  return offer.performanceFingerprint.profileId.length > 0 ? 85 : 40;
}

function reliabilityScore(offer: ProductiveCapacityOfferV1): number {
  let score = 60;
  if (offer.supplyTier === 'INDEPENDENTLY_VERIFIED') {
    score += 20;
  }
  if (offer.telemetryEvidenceIds.length > 0) {
    score += 5;
  }
  return Math.min(100, score);
}