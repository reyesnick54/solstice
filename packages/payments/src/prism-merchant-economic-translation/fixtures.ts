import type { MerchantPaymentMethod } from './taxonomy.ts';
import type { MerchantEconomicOffer, MerchantPaymentIntent, MerchantRegistryEntry } from './types.ts';

const LODGING_PAYMENT_METHODS = Object.freeze([
  'CARD',
  'BANK_TRANSFER',
  'EXTERNAL_STABLECOIN_RAIL',
] as const satisfies readonly MerchantPaymentMethod[]);

export const METL_FIXTURE_NOW = '2026-11-29T06:45:00.000Z' as const;
export const METL_FIXTURE_EXPIRES = '2026-12-01T00:00:00.000Z' as const;

export const METL_FIXTURE_MERCHANT_ACCOMMODATION: MerchantRegistryEntry = Object.freeze({
  schemaVersion: 'prism.merchant-registry-entry.v1',
  merchantId: 'merchant:sim:lodging-uk',
  legalEntityRef: 'le:sim:lodging-uk-ltd',
  beneficialOwnershipVerificationRef: 'bov:sim:lodging-uk',
  jurisdiction: 'GB',
  merchantCategory: 'ACCOMMODATION',
  supportedProductsAndServices: Object.freeze(['HOTEL_NIGHT', 'SERVICED_APARTMENT']),
  acceptedSettlementCurrencies: Object.freeze(['GBP']),
  supportedPaymentMethods: LODGING_PAYMENT_METHODS,
  verifiedPayoutDestinations: Object.freeze([
    Object.freeze({
      destinationId: 'payout:lodging-primary',
      railRef: 'rail:sim:gbp-domestic',
      currency: 'GBP',
      accountRef: 'acct:merchant:lodging-primary',
      verifiedAt: METL_FIXTURE_NOW,
      evidenceRef: 'evidence:payout:lodging-primary',
    }),
  ]),
  regulatoryEligibilityRef: 'reg:sim:gb-psr',
  riskClassification: 'STANDARD',
  refundPolicyRef: 'policy:refund:lodging-v1',
  settlementRequirementsRef: 'policy:settlement:lodging-v1',
  operationalStatus: 'ACTIVE',
});

export const METL_FIXTURE_MERCHANT_COMPUTE: MerchantRegistryEntry = Object.freeze({
  ...METL_FIXTURE_MERCHANT_ACCOMMODATION,
  merchantId: 'merchant:sim:compute-us',
  legalEntityRef: 'le:sim:compute-cloud-inc',
  beneficialOwnershipVerificationRef: 'bov:sim:compute-us',
  jurisdiction: 'US',
  merchantCategory: 'COMPUTE_CAPACITY',
  supportedProductsAndServices: Object.freeze(['GPU_HOUR', 'INFERENCE_BLOCK']),
  acceptedSettlementCurrencies: Object.freeze(['USD']),
  verifiedPayoutDestinations: Object.freeze([
    Object.freeze({
      destinationId: 'payout:compute-primary',
      railRef: 'rail:sim:usd-ach',
      currency: 'USD',
      accountRef: 'acct:merchant:compute-primary',
      verifiedAt: METL_FIXTURE_NOW,
      evidenceRef: 'evidence:payout:compute-primary',
    }),
  ]),
});

export function fixtureOffer(overrides: Partial<MerchantEconomicOffer> = {}): MerchantEconomicOffer {
  return Object.freeze({
    schemaVersion: 'prism.merchant-economic-offer.v1',
    offerId: 'offer:sim:lodging-night',
    merchantId: METL_FIXTURE_MERCHANT_ACCOMMODATION.merchantId,
    productOrServiceDescription: 'One night serviced apartment — simulation',
    purchasePriceMinor: 18_500n,
    currency: 'GBP',
    applicableTaxes: Object.freeze([
      Object.freeze({ taxCode: 'VAT', amountMinor: 3_700n, jurisdiction: 'GB' }),
    ]),
    serviceAvailabilityRef: 'availability:sim:lodging:001',
    reservationRequired: true,
    deliveryConditionsRef: 'delivery:lodging:check-in',
    refundTermsRef: 'refund:lodging:partial-before-checkin',
    expiresAt: METL_FIXTURE_EXPIRES,
    providerEvidenceRef: 'evidence:offer:lodging:001',
    ...overrides,
  });
}

export function fixturePaymentIntent(overrides: Partial<MerchantPaymentIntent> = {}): MerchantPaymentIntent {
  const offer = fixtureOffer();
  return Object.freeze({
    schemaVersion: 'prism.merchant-payment-intent.v1',
    paymentIntentId: 'mpi:sim:lodging-001',
    customerRef: 'customer:sim:uk-001',
    merchantId: offer.merchantId,
    offerId: offer.offerId,
    purchaseAmountMinor: offer.purchasePriceMinor,
    currency: offer.currency,
    selectedFundingSource: 'CUSTOMER_FIAT_BALANCE',
    accessEntitlementRef: null,
    nativeAssetConversionRef: null,
    maxAuthorizedFeesMinor: 250n,
    maxSlippageBps: 50,
    settlementRouteRef: 'rail:sim:gbp-domestic',
    complianceEvidenceRef: 'compliance:sim:pass',
    authorizationRef: 'auth:sim:ea-digest-001',
    expiresAt: METL_FIXTURE_EXPIRES,
    status: 'DRAFT',
    payoutDestinationId: 'payout:lodging-primary',
    ...overrides,
  });
}