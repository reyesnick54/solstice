import type { AccountingBucket, DeliveryEvidenceKind, FundingSourceKind, MerchantOperationalStatus, MerchantPaymentMethod, MerchantRiskClass, MetlMonitoringSignal, PaymentIntentStatus } from './taxonomy.ts';

export type PrismUtcInstant = string;

export type VerifiedPayoutDestination = {
  readonly destinationId: string;
  readonly railRef: string;
  readonly currency: string;
  readonly accountRef: string;
  readonly verifiedAt: PrismUtcInstant;
  readonly evidenceRef: string;
};

export type MerchantRegistryEntry = {
  readonly schemaVersion: typeof import('./constants.ts').METL_MERCHANT_REGISTRY_SCHEMA;
  readonly merchantId: string;
  readonly legalEntityRef: string;
  readonly beneficialOwnershipVerificationRef: string;
  readonly jurisdiction: string;
  readonly merchantCategory: string;
  readonly supportedProductsAndServices: readonly string[];
  readonly acceptedSettlementCurrencies: readonly string[];
  readonly supportedPaymentMethods: readonly MerchantPaymentMethod[];
  readonly verifiedPayoutDestinations: readonly VerifiedPayoutDestination[];
  readonly regulatoryEligibilityRef: string | null;
  readonly riskClassification: MerchantRiskClass;
  readonly refundPolicyRef: string;
  readonly settlementRequirementsRef: string;
  readonly operationalStatus: MerchantOperationalStatus;
};

export type ApplicableTaxLine = {
  readonly taxCode: string;
  readonly amountMinor: bigint;
  readonly jurisdiction: string;
};

export type MerchantEconomicOffer = {
  readonly schemaVersion: typeof import('./constants.ts').METL_MERCHANT_OFFER_SCHEMA;
  readonly offerId: string;
  readonly merchantId: string;
  readonly productOrServiceDescription: string;
  readonly purchasePriceMinor: bigint;
  readonly currency: string;
  readonly applicableTaxes: readonly ApplicableTaxLine[];
  readonly serviceAvailabilityRef: string;
  readonly reservationRequired: boolean;
  readonly deliveryConditionsRef: string;
  readonly refundTermsRef: string;
  readonly expiresAt: PrismUtcInstant;
  readonly providerEvidenceRef: string;
};

export type NativeAssetConversionReference = {
  readonly conversionRequestRef: string;
  readonly assetId: 'SUNREY' | 'MOONREY';
  readonly authorizedSaleQuantityScaled: bigint;
  readonly executableLiquidityRef: string;
  readonly separateCapabilityGateRef: string;
  readonly settlementProceedsCurrency: string;
  readonly maxSlippageBps: number;
};

export type MerchantPaymentIntent = {
  readonly schemaVersion: typeof import('./constants.ts').METL_PAYMENT_INTENT_SCHEMA;
  readonly paymentIntentId: string;
  readonly customerRef: string;
  readonly merchantId: string;
  readonly offerId: string;
  readonly purchaseAmountMinor: bigint;
  readonly currency: string;
  readonly selectedFundingSource: FundingSourceKind;
  readonly accessEntitlementRef: string | null;
  readonly nativeAssetConversionRef: NativeAssetConversionReference | null;
  readonly maxAuthorizedFeesMinor: bigint;
  readonly maxSlippageBps: number;
  readonly settlementRouteRef: string;
  readonly complianceEvidenceRef: string;
  readonly authorizationRef: string | null;
  readonly expiresAt: PrismUtcInstant;
  readonly status: PaymentIntentStatus;
  readonly payoutDestinationId: string;
};

export type FundingComponent = {
  readonly componentId: string;
  readonly kind: FundingSourceKind;
  readonly amountMinor: bigint;
  readonly currency: string;
  readonly accountingBucket: AccountingBucket;
  readonly sourceRef: string;
  readonly authorizationRef: string | null;
  readonly consumed: boolean;
};

export type MerchantFundingComposition = {
  readonly schemaVersion: typeof import('./constants.ts').METL_FUNDING_COMPOSITION_SCHEMA;
  readonly compositionId: string;
  readonly paymentIntentId: string;
  readonly totalMinor: bigint;
  readonly currency: string;
  readonly components: readonly FundingComponent[];
  readonly tokenConversionContributionMinor: bigint;
  readonly duplicateGuardDigest: string;
};

export type DeliveryEvidenceRecord = {
  readonly evidenceId: string;
  readonly paymentIntentId: string;
  readonly kind: DeliveryEvidenceKind;
  readonly verified: boolean;
  readonly evidenceRef: string;
  readonly recordedAt: PrismUtcInstant;
  readonly merchantAssertionOnly: boolean;
};

export type MerchantSettlementCertificate = {
  readonly schemaVersion: typeof import('./constants.ts').METL_SETTLEMENT_CERTIFICATE_SCHEMA;
  readonly certificateId: string;
  readonly paymentIntentId: string;
  readonly merchantId: string;
  readonly settlementCurrency: string;
  readonly settledAmountMinor: bigint;
  readonly escCapsuleRef: string | null;
  readonly atlasConditionalSettlementRef: string | null;
  readonly deliveryEvidenceRefs: readonly string[];
  readonly issuedAt: PrismUtcInstant;
  readonly conditionalRelease: boolean;
};

export type RefundAllocationLine = {
  readonly componentId: string;
  readonly amountMinor: bigint;
  readonly accountingBucket: AccountingBucket;
  readonly repurchaseNativeAsset: false;
};

export type MerchantRefundRecord = {
  readonly refundId: string;
  readonly paymentIntentId: string;
  readonly reason: string;
  readonly totalRefundMinor: bigint;
  readonly currency: string;
  readonly allocations: readonly RefundAllocationLine[];
  readonly issuedAt: PrismUtcInstant;
};

export type MetlMonitoringAlert = {
  readonly alertId: string;
  readonly signal: MetlMonitoringSignal;
  readonly paymentIntentId: string | null;
  readonly merchantId: string | null;
  readonly detail: string;
  readonly raisedAt: PrismUtcInstant;
};

export type MetlOperationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: string; readonly message: string };