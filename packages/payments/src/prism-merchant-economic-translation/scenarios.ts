import { METL_NATIVE_ASSET_FUNDING_GATE_REF, PRISM_METL_CAPABILITY } from './constants.ts';
import { createPrismMetlService, invalidateIntentOnPayoutDrift } from './orchestrator.ts';
import { recordDeliveryEvidence } from './delivery.ts';
import { InMemoryMerchantRegistryStore } from './registry.ts';
import {
  METL_FIXTURE_MERCHANT_ACCOMMODATION,
  METL_FIXTURE_MERCHANT_COMPUTE,
  METL_FIXTURE_NOW,
  fixtureOffer,
  fixturePaymentIntent,
} from './fixtures.ts';

export type MetlScenarioResult = {
  readonly scenarioId: string;
  readonly passed: boolean;
  readonly detail: string;
};

export function runPrismMetlScenarioSuite(): readonly MetlScenarioResult[] {
  const registry = new InMemoryMerchantRegistryStore();
  registry.registerMerchant(METL_FIXTURE_MERCHANT_ACCOMMODATION);
  registry.registerMerchant(METL_FIXTURE_MERCHANT_COMPUTE);
  registry.registerOffer(fixtureOffer());
  registry.registerOffer(
    fixtureOffer({
      offerId: 'offer:sim:compute-hour',
      merchantId: METL_FIXTURE_MERCHANT_COMPUTE.merchantId,
      productOrServiceDescription: 'GPU hour — simulation',
      purchasePriceMinor: 4_250n,
      currency: 'USD',
      applicableTaxes: Object.freeze([]),
    }),
  );

  const service = createPrismMetlService(registry);
  const results: MetlScenarioResult[] = [];

  const scenarioA = service.composeFunding({
    intent: fixturePaymentIntent(),
    availableCustomerFiatMinor: 50_000n,
    accessEntitlementFundedMinor: 0n,
    corporateTreasuryMinor: 0n,
    srSaleProceedsMinor: 0n,
    mrSaleProceedsMinor: 0n,
    externalFiatFundingMinor: 0n,
    priorEntitlementConsumptions: new Set(),
  });
  results.push({
    scenarioId: 'A',
    passed: scenarioA.ok,
    detail: 'Customer purchases accommodation using available fiat',
  });

  const scenarioB = service.composeFunding({
    intent: fixturePaymentIntent({
      selectedFundingSource: 'ACCESS_ENTITLEMENT',
      accessEntitlementRef: 'entitlement:sim:lodging-pass',
    }),
    availableCustomerFiatMinor: 0n,
    accessEntitlementFundedMinor: 20_000n,
    corporateTreasuryMinor: 0n,
    srSaleProceedsMinor: 0n,
    mrSaleProceedsMinor: 0n,
    externalFiatFundingMinor: 0n,
    priorEntitlementConsumptions: new Set(),
  });
  results.push({
    scenarioId: 'B',
    passed: scenarioB.ok,
    detail: 'Customer applies eligible independently funded Access entitlement',
  });

  const scenarioC = service.composeFunding({
    intent: fixturePaymentIntent({
      selectedFundingSource: 'SR_SALE_PROCEEDS',
      nativeAssetConversionRef: Object.freeze({
        conversionRequestRef: 'conv:sr:001',
        assetId: 'SUNREY',
        authorizedSaleQuantityScaled: 1_000_000n,
        executableLiquidityRef: 'liquidity:sr:sim-001',
        separateCapabilityGateRef: METL_NATIVE_ASSET_FUNDING_GATE_REF,
        settlementProceedsCurrency: 'GBP',
        maxSlippageBps: 100,
      }),
    }),
    availableCustomerFiatMinor: 0n,
    accessEntitlementFundedMinor: 0n,
    corporateTreasuryMinor: 0n,
    srSaleProceedsMinor: 25_000n,
    mrSaleProceedsMinor: 0n,
    externalFiatFundingMinor: 0n,
    priorEntitlementConsumptions: new Set(),
    nativeLiquidityFiatMinor: 25_000n,
    nativeCapabilityGateApproved: true,
  });
  results.push({
    scenarioId: 'C',
    passed: scenarioC.ok,
    detail: 'Customer separately sells SR and uses settled fiat proceeds',
  });

  const scenarioD = service.composeFunding({
    intent: fixturePaymentIntent({
      paymentIntentId: 'mpi:sim:compute-001',
      merchantId: METL_FIXTURE_MERCHANT_COMPUTE.merchantId,
      offerId: 'offer:sim:compute-hour',
      purchaseAmountMinor: 4_250n,
      currency: 'USD',
      payoutDestinationId: 'payout:compute-primary',
      settlementRouteRef: 'rail:sim:usd-ach',
      selectedFundingSource: 'MR_SALE_PROCEEDS',
      nativeAssetConversionRef: Object.freeze({
        conversionRequestRef: 'conv:mr:001',
        assetId: 'MOONREY',
        authorizedSaleQuantityScaled: 2_000_000n,
        executableLiquidityRef: 'liquidity:mr:sim-001',
        separateCapabilityGateRef: METL_NATIVE_ASSET_FUNDING_GATE_REF,
        settlementProceedsCurrency: 'USD',
        maxSlippageBps: 75,
      }),
    }),
    availableCustomerFiatMinor: 0n,
    accessEntitlementFundedMinor: 0n,
    corporateTreasuryMinor: 0n,
    srSaleProceedsMinor: 0n,
    mrSaleProceedsMinor: 10_000n,
    externalFiatFundingMinor: 0n,
    priorEntitlementConsumptions: new Set(),
    nativeLiquidityFiatMinor: 10_000n,
    nativeCapabilityGateApproved: true,
  });
  results.push({
    scenarioId: 'D',
    passed: scenarioD.ok,
    detail: 'Customer separately sells MR to purchase compute capacity',
  });

  const scenarioE = service.composeFunding({
    intent: fixturePaymentIntent({
      settlementRouteRef: 'rail:EXTERNAL_STABLECOIN_SETTLEMENT_PROVIDER:sim',
    }),
    availableCustomerFiatMinor: 50_000n,
    accessEntitlementFundedMinor: 0n,
    corporateTreasuryMinor: 0n,
    srSaleProceedsMinor: 0n,
    mrSaleProceedsMinor: 0n,
    externalFiatFundingMinor: 0n,
    priorEntitlementConsumptions: new Set(),
  });
  const authE =
    scenarioE.ok &&
    service.authorizePurchase(
      { ...scenarioE.intent, authorizationRef: 'auth:sim:stablecoin' },
      scenarioE.composition,
    );
  results.push({
    scenarioId: 'E',
    passed: Boolean(authE && authE.ok),
    detail: 'Merchant receives fiat through external stablecoin-enabled provider',
  });

  const failedDelivery = service.settleMerchant({
    intent: fixturePaymentIntent({ status: 'AUTHORIZED', authorizationRef: 'auth:sim:001' }),
    composition:
      scenarioA.ok && 'composition' in scenarioA
        ? scenarioA.composition
        : {
            schemaVersion: 'prism.merchant-funding-composition.v1',
            compositionId: 'mfc:fail',
            paymentIntentId: 'mpi:sim:lodging-001',
            totalMinor: 18_500n,
            currency: 'GBP',
            components: Object.freeze([]),
            tokenConversionContributionMinor: 0n,
            duplicateGuardDigest: 'x',
          },
    now: METL_FIXTURE_NOW,
    deliveryVerified: false,
    deliveryEvidenceRefs: Object.freeze([]),
  });
  results.push({
    scenarioId: 'F',
    passed: !failedDelivery.ok,
    detail: 'Merchant fails to deliver — settlement remains blocked',
  });

  const partialRefund = service.refund({
    paymentIntentId: 'mpi:sim:lodging-001',
    composition:
      scenarioA.ok && 'composition' in scenarioA
        ? scenarioA.composition
        : {
            schemaVersion: 'prism.merchant-funding-composition.v1',
            compositionId: 'mfc:partial',
            paymentIntentId: 'mpi:sim:lodging-001',
            totalMinor: 18_500n,
            currency: 'GBP',
            components: Object.freeze([
              Object.freeze({
                componentId: 'fund:primary',
                kind: 'CUSTOMER_FIAT_BALANCE' as const,
                amountMinor: 18_500n,
                currency: 'GBP',
                accountingBucket: 'CUSTOMER_FIAT' as const,
                sourceRef: 'customer:sim:uk-001',
                authorizationRef: 'auth:sim:001',
                consumed: true,
              }),
            ]),
            tokenConversionContributionMinor: 0n,
            duplicateGuardDigest: 'y',
          },
    refundMinor: 9_250n,
    currency: 'GBP',
    reason: 'partial_fulfillment',
    now: METL_FIXTURE_NOW,
  });
  results.push({
    scenarioId: 'G',
    passed: partialRefund.allocations.every((row) => row.repurchaseNativeAsset === false),
    detail: 'Partial fulfillment triggers partial refund without SR/MR repurchase',
  });

  const scenarioH = service.composeFunding({
    intent: fixturePaymentIntent({
      selectedFundingSource: 'SR_SALE_PROCEEDS',
      nativeAssetConversionRef: Object.freeze({
        conversionRequestRef: 'conv:sr:illiquid',
        assetId: 'SUNREY',
        authorizedSaleQuantityScaled: 1_000_000n,
        executableLiquidityRef: 'liquidity:sr:thin',
        separateCapabilityGateRef: METL_NATIVE_ASSET_FUNDING_GATE_REF,
        settlementProceedsCurrency: 'GBP',
        maxSlippageBps: 50,
      }),
    }),
    availableCustomerFiatMinor: 0n,
    accessEntitlementFundedMinor: 0n,
    corporateTreasuryMinor: 0n,
    srSaleProceedsMinor: 0n,
    mrSaleProceedsMinor: 0n,
    externalFiatFundingMinor: 0n,
    priorEntitlementConsumptions: new Set(),
    nativeLiquidityFiatMinor: 100n,
    nativeCapabilityGateApproved: true,
  });
  results.push({
    scenarioId: 'H',
    passed: !scenarioH.ok,
    detail: 'Insufficient native executable liquidity blocks purchase',
  });

  const firstEntitlement = service.composeFunding({
    intent: fixturePaymentIntent({
      paymentIntentId: 'mpi:ent:1',
      selectedFundingSource: 'ACCESS_ENTITLEMENT',
      accessEntitlementRef: 'entitlement:dup',
    }),
    availableCustomerFiatMinor: 0n,
    accessEntitlementFundedMinor: 20_000n,
    corporateTreasuryMinor: 0n,
    srSaleProceedsMinor: 0n,
    mrSaleProceedsMinor: 0n,
    externalFiatFundingMinor: 0n,
    priorEntitlementConsumptions: new Set(),
  });
  if (firstEntitlement.ok) {
    service.authorizePurchase(firstEntitlement.intent, firstEntitlement.composition);
  }
  const duplicateEntitlement = service.composeFunding({
    intent: fixturePaymentIntent({
      paymentIntentId: 'mpi:ent:2',
      selectedFundingSource: 'ACCESS_ENTITLEMENT',
      accessEntitlementRef: 'entitlement:dup',
    }),
    availableCustomerFiatMinor: 0n,
    accessEntitlementFundedMinor: 20_000n,
    corporateTreasuryMinor: 0n,
    srSaleProceedsMinor: 0n,
    mrSaleProceedsMinor: 0n,
    externalFiatFundingMinor: 0n,
    priorEntitlementConsumptions: new Set(),
  });
  results.push({
    scenarioId: 'I',
    passed: !duplicateEntitlement.ok,
    detail: 'Unauthorized duplicate Access entitlement consumption prevented',
  });

  const drift = invalidateIntentOnPayoutDrift({
    intent: fixturePaymentIntent({ authorizationRef: 'auth:sim:001' }),
    proposedDestinationId: 'payout:forged',
  });
  results.push({
    scenarioId: 'J',
    passed: drift.invalidated,
    detail: 'Merchant payout destination change after authorization invalidates intent',
  });

  void recordDeliveryEvidence;
  void PRISM_METL_CAPABILITY;

  return Object.freeze(results);
}