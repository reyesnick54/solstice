import type { MetlMonitoringSnapshot } from './monitoring.ts';
import type { HeliosMetlAdvisory } from './helios-advisory.ts';
import type { MerchantRegistryEntry, MerchantEconomicOffer } from './types.ts';

export function serializeMerchantRegistryForApi(merchants: readonly MerchantRegistryEntry[]) {
  return Object.freeze({
    schema: 'sunrey.prism.metl.merchant-registry.v1',
    merchants: Object.freeze(
      merchants.map((merchant) =>
        Object.freeze({
          merchantId: merchant.merchantId,
          legalEntityRef: merchant.legalEntityRef,
          jurisdiction: merchant.jurisdiction,
          merchantCategory: merchant.merchantCategory,
          operationalStatus: merchant.operationalStatus,
          acceptedSettlementCurrencies: Object.freeze([...merchant.acceptedSettlementCurrencies]),
          riskClassification: merchant.riskClassification,
        }),
      ),
    ),
  });
}

export function serializeMerchantOffersForApi(offers: readonly MerchantEconomicOffer[]) {
  return Object.freeze({
    schema: 'sunrey.consumer.metl.offers.v1',
    offers: Object.freeze(
      offers.map((offer) =>
        Object.freeze({
          offerId: offer.offerId,
          merchantId: offer.merchantId,
          description: offer.productOrServiceDescription,
          purchasePriceMinor: offer.purchasePriceMinor.toString(),
          currency: offer.currency,
          expiresAt: offer.expiresAt,
        }),
      ),
    ),
  });
}

export function serializeHeliosAdvisoryForApi(advisory: HeliosMetlAdvisory) {
  return Object.freeze({
    schema: 'sunrey.prism.metl.helios-advisory.v1',
    advisoryId: advisory.advisoryId,
    mayAuthorizePurchase: advisory.mayAuthorizePurchase,
    offerRankings: advisory.offerRankings,
    routeComparisons: advisory.routeComparisons.map((row) =>
      Object.freeze({ ...row, estimatedFeeMinor: row.estimatedFeeMinor.toString() }),
    ),
    entitlementRecommendation: advisory.entitlementRecommendation,
    anomalyFlags: advisory.anomalyFlags,
  });
}

export function serializeMetlMonitoringForApi(snapshot: MetlMonitoringSnapshot) {
  return Object.freeze({
    schema: 'sunrey.prism.metl.monitoring.v1',
    pendingPurchases: snapshot.pendingPurchases,
    pendingRefunds: snapshot.pendingRefunds,
    pendingPayouts: snapshot.pendingPayouts,
    fulfillmentGaps: snapshot.fulfillmentGaps,
    financialDiscrepancies: snapshot.financialDiscrepancies,
    alerts: snapshot.alerts,
  });
}