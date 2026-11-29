export {
  PRISM_METL_CAPABILITY_ID,
  PRISM_METL_SCHEMA_VERSION,
  PRISM_METL_CAPABILITY,
  PRISM_METL_POSTURE,
  METL_MERCHANT_REGISTRY_SCHEMA,
  METL_MERCHANT_OFFER_SCHEMA,
  METL_PAYMENT_INTENT_SCHEMA,
  METL_FUNDING_COMPOSITION_SCHEMA,
  METL_SETTLEMENT_CERTIFICATE_SCHEMA,
  METL_NATIVE_ASSET_FUNDING_GATE_REF,
  METL_EVIDENCE_KIND,
} from './constants.ts';

export * from './taxonomy.ts';
export type * from './types.ts';

export {
  assertAccessV1TokenConversionZero,
  assertFundingBucketsDistinct,
  assertNoEntitlementAsTransferableCurrency,
  assertNativeConversionGated,
  assertAuthorizationPresentForSettlement,
} from './invariants.ts';

export { composeMerchantFunding, type ComposeFundingInput } from './funding-composition.ts';
export {
  evaluateNativeAssetConversionFunding,
  type ExecutableLiquiditySnapshot,
  type NativeConversionEvaluation,
} from './native-conversion-gate.ts';

export {
  InMemoryMerchantRegistryStore,
  merchantAcceptsCurrency,
  resolveVerifiedPayoutDestination,
  type MerchantRegistryStore,
} from './registry.ts';

export {
  planMerchantSettlement,
  issueMerchantSettlementCertificate,
  detectPayoutDestinationDrift,
  type MerchantSettlementPlan,
} from './settlement.ts';

export { recordDeliveryEvidence, mayReleaseConditionalSettlement, classifyFulfillmentOutcome } from './delivery.ts';
export { buildMerchantRefund } from './refunds.ts';

export {
  createSimulationHeliosMetlPort,
  buildHeliosMetlAdvisory,
  type HeliosMetlIntelligencePort,
  type HeliosMetlAdvisory,
} from './helios-advisory.ts';

export { MetlMonitoringCollector, type MetlMonitoringSnapshot } from './monitoring.ts';
export { bindMetlAtlasSettlementCertificate, type MerchantReconciliationRow } from './reconciliation.ts';

export {
  createPrismMetlService,
  invalidateIntentOnPayoutDrift,
  type PrismMetlService,
  type ComposeAndAuthorizeInput,
  type ComposeFundingResult,
} from './orchestrator.ts';

export {
  METL_FIXTURE_NOW,
  METL_FIXTURE_EXPIRES,
  METL_FIXTURE_MERCHANT_ACCOMMODATION,
  METL_FIXTURE_MERCHANT_COMPUTE,
  fixtureOffer,
  fixturePaymentIntent,
} from './fixtures.ts';

export { runPrismMetlScenarioSuite, type MetlScenarioResult } from './scenarios.ts';

export {
  serializeMerchantRegistryForApi,
  serializeMerchantOffersForApi,
  serializeHeliosAdvisoryForApi,
  serializeMetlMonitoringForApi,
} from './api-serialization.ts';