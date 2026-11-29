import { composeMerchantFunding } from './funding-composition.ts';
import { classifyFulfillmentOutcome, mayReleaseConditionalSettlement, recordDeliveryEvidence } from './delivery.ts';
import { assertAuthorizationPresentForSettlement, assertNativeConversionGated } from './invariants.ts';
import { evaluateNativeAssetConversionFunding } from './native-conversion-gate.ts';
import { buildMerchantRefund } from './refunds.ts';
import type { MerchantRegistryStore } from './registry.ts';
import { merchantAcceptsCurrency, resolveVerifiedPayoutDestination } from './registry.ts';
import { bindMetlAtlasSettlementCertificate } from './reconciliation.ts';
import {
  detectPayoutDestinationDrift,
  issueMerchantSettlementCertificate,
  planMerchantSettlement,
} from './settlement.ts';
import { MetlMonitoringCollector } from './monitoring.ts';
import type { DeliveryEvidenceRecord, MerchantFundingComposition, MerchantPaymentIntent, MerchantSettlementCertificate } from './types.ts';

export type PrismMetlService = {
  readonly composeFunding: (input: ComposeAndAuthorizeInput) => ComposeFundingResult;
  readonly authorizePurchase: (intent: MerchantPaymentIntent, composition: MerchantFundingComposition) => AuthorizeResult;
  readonly settleMerchant: (input: SettleInput) => SettleResult;
  readonly recordFulfillment: (input: FulfillmentInput) => FulfillmentResult;
  readonly refund: (input: RefundInput) => RefundResult;
  readonly monitoring: MetlMonitoringCollector;
};

export type ComposeAndAuthorizeInput = {
  readonly intent: MerchantPaymentIntent;
  readonly availableCustomerFiatMinor: bigint;
  readonly accessEntitlementFundedMinor: bigint;
  readonly corporateTreasuryMinor: bigint;
  readonly srSaleProceedsMinor: bigint;
  readonly mrSaleProceedsMinor: bigint;
  readonly externalFiatFundingMinor: bigint;
  readonly priorEntitlementConsumptions: ReadonlySet<string>;
  readonly nativeLiquidityFiatMinor?: bigint;
  readonly nativeCapabilityGateApproved?: boolean;
};

export type ComposeFundingResult =
  | { readonly ok: true; readonly composition: MerchantFundingComposition; readonly intent: MerchantPaymentIntent }
  | { readonly ok: false; readonly code: string; readonly message: string };

export type AuthorizeResult =
  | { readonly ok: true; readonly intent: MerchantPaymentIntent }
  | { readonly ok: false; readonly code: string; readonly message: string };

export type SettleInput = {
  readonly intent: MerchantPaymentIntent;
  readonly composition: MerchantFundingComposition;
  readonly now: string;
  readonly deliveryVerified: boolean;
  readonly deliveryEvidenceRefs: readonly string[];
};

export type SettleResult =
  | { readonly ok: true; readonly certificate: MerchantSettlementCertificate }
  | { readonly ok: false; readonly code: string; readonly message: string };

export type FulfillmentInput = {
  readonly paymentIntentId: string;
  readonly kind: import('./taxonomy.ts').DeliveryEvidenceKind;
  readonly evidenceRef: string;
  readonly verified: boolean;
  readonly merchantAssertionOnly: boolean;
  readonly now: string;
};

export type FulfillmentResult = { readonly evidence: DeliveryEvidenceRecord; readonly outcome: ReturnType<typeof classifyFulfillmentOutcome> };

export type RefundInput = {
  readonly paymentIntentId: string;
  readonly composition: MerchantFundingComposition;
  readonly refundMinor: bigint;
  readonly currency: string;
  readonly reason: string;
  readonly now: string;
};

export type RefundResult = ReturnType<typeof buildMerchantRefund>;

export function createPrismMetlService(registry: MerchantRegistryStore): PrismMetlService {
  const monitoring = new MetlMonitoringCollector();
  const fulfillmentByIntent = new Map<string, DeliveryEvidenceRecord[]>();
  const consumedEntitlements = new Set<string>();

  const composeFunding = (input: ComposeAndAuthorizeInput): ComposeFundingResult => {
    const merchant = registry.getMerchant(input.intent.merchantId);
    const offer = registry.getOffer(input.intent.offerId);
    if (!merchant || !offer) {
      return { ok: false, code: 'MERCHANT_OR_OFFER_UNKNOWN', message: 'Merchant or offer not registered' };
    }
    if (!merchantAcceptsCurrency(merchant, input.intent.currency)) {
      return { ok: false, code: 'CURRENCY_NOT_ACCEPTED', message: 'Merchant does not accept settlement currency' };
    }

    const gateFailure = assertNativeConversionGated(input.intent);
    if (gateFailure) {
      return { ok: false, code: gateFailure.code, message: gateFailure.message };
    }

    if (input.intent.nativeAssetConversionRef) {
      const evaluation = evaluateNativeAssetConversionFunding({
        conversion: input.intent.nativeAssetConversionRef,
        requiredFiatMinor: input.intent.purchaseAmountMinor,
        liquidity: {
          liquidityRef: input.intent.nativeAssetConversionRef.executableLiquidityRef,
          assetId: input.intent.nativeAssetConversionRef.assetId,
          executableFiatMinor: input.nativeLiquidityFiatMinor ?? 0n,
          asOf: input.intent.expiresAt,
          evidenceRef: 'evidence:liquidity:sim',
        },
        capabilityGateApproved: input.nativeCapabilityGateApproved ?? false,
      });
      if (!evaluation.allowed) {
        monitoring.raise('FINANCIAL_DISCREPANCY', evaluation.message, input.intent.expiresAt, {
          paymentIntentId: input.intent.paymentIntentId,
          merchantId: input.intent.merchantId,
        });
        return { ok: false, code: evaluation.code, message: evaluation.message };
      }
    }

    const composed = composeMerchantFunding({
      intent: input.intent,
      availableCustomerFiatMinor: input.availableCustomerFiatMinor,
      accessEntitlementFundedMinor: input.accessEntitlementFundedMinor,
      corporateTreasuryMinor: input.corporateTreasuryMinor,
      srSaleProceedsMinor: input.srSaleProceedsMinor,
      mrSaleProceedsMinor: input.mrSaleProceedsMinor,
      externalFiatFundingMinor: input.externalFiatFundingMinor,
      priorEntitlementConsumptions: new Set([...consumedEntitlements, ...input.priorEntitlementConsumptions]),
    });
    if (!composed.composition || composed.failure) {
      if (composed.failure?.code === 'DUPLICATE_ENTITLEMENT_CONSUMPTION') {
        monitoring.raise('DUPLICATE_ENTITLEMENT_ATTEMPT', composed.failure.message, input.intent.expiresAt, {
          paymentIntentId: input.intent.paymentIntentId,
        });
      }
      return {
        ok: false,
        code: composed.failure?.code ?? 'COMPOSE_FAILED',
        message: composed.failure?.message ?? 'funding composition failed',
      };
    }

    const intent: MerchantPaymentIntent = Object.freeze({
      ...input.intent,
      status: 'FUNDING_COMPOSED',
    });
    return { ok: true, composition: composed.composition, intent };
  };

  const authorizePurchase = (
    intent: MerchantPaymentIntent,
    composition: MerchantFundingComposition,
  ): AuthorizeResult => {
    if (!intent.authorizationRef) {
      return { ok: false, code: 'AUTHORIZATION_MISSING', message: 'Purchases require existing authorization reference' };
    }
    const authorized: MerchantPaymentIntent = Object.freeze({ ...intent, status: 'AUTHORIZED' });
    const failure = assertAuthorizationPresentForSettlement(authorized);
    if (failure) {
      return { ok: false, code: failure.code, message: failure.message };
    }
    if (intent.accessEntitlementRef) {
      consumedEntitlements.add(intent.accessEntitlementRef);
    }
    void composition;
    return { ok: true, intent: authorized };
  };

  const settleMerchant = (input: SettleInput): SettleResult => {
    const merchant = registry.getMerchant(input.intent.merchantId);
    if (!merchant) {
      return { ok: false, code: 'MERCHANT_UNKNOWN', message: 'Merchant not registered' };
    }
    const planned = planMerchantSettlement({
      intent: input.intent,
      composition: input.composition,
      merchant,
      now: input.now,
    });
    if (!planned.plan) {
      return {
        ok: false,
        code: planned.code ?? 'SETTLEMENT_PLAN_FAILED',
        message: planned.message ?? 'unable to plan settlement',
      };
    }

    const evidence = fulfillmentByIntent.get(input.intent.paymentIntentId) ?? [];
    const mayRelease =
      input.deliveryVerified || mayReleaseConditionalSettlement(evidence) || !planned.plan.conditionalRelease;
    const cert = issueMerchantSettlementCertificate({
      plan: planned.plan,
      intent: input.intent,
      deliveryEvidenceRefs: input.deliveryEvidenceRefs,
      deliveryVerified: mayRelease,
      now: input.now,
    });
    if (!cert.certificate) {
      monitoring.raise('FULFILLMENT_GAP', cert.blocked ?? 'settlement blocked', input.now, {
        paymentIntentId: input.intent.paymentIntentId,
        merchantId: input.intent.merchantId,
      });
      return {
        ok: false,
        code: cert.blocked ?? 'SETTLEMENT_BLOCKED',
        message: 'Conditional settlement blocked pending verified delivery',
      };
    }
    bindMetlAtlasSettlementCertificate(cert.certificate, input.now);
    return { ok: true, certificate: cert.certificate };
  };

  const recordFulfillment = (input: FulfillmentInput): FulfillmentResult => {
    const evidence = recordDeliveryEvidence(input);
    const list = fulfillmentByIntent.get(input.paymentIntentId) ?? [];
    list.push(evidence);
    fulfillmentByIntent.set(input.paymentIntentId, list);
    return { evidence, outcome: classifyFulfillmentOutcome(list) };
  };

  const refund = (input: RefundInput): RefundResult => buildMerchantRefund(input);

  return Object.freeze({
    composeFunding,
    authorizePurchase,
    settleMerchant,
    recordFulfillment,
    refund,
    monitoring,
  });
}

export function invalidateIntentOnPayoutDrift(input: {
  readonly intent: MerchantPaymentIntent;
  readonly proposedDestinationId: string;
}): { readonly invalidated: boolean; readonly code?: string } {
  const drift = detectPayoutDestinationDrift({
    authorizedDestinationId: input.intent.payoutDestinationId,
    proposedDestinationId: input.proposedDestinationId,
  });
  if (drift) {
    return { invalidated: true, code: 'PAYOUT_DESTINATION_DRIFT' };
  }
  return { invalidated: false };
}

export { resolveVerifiedPayoutDestination };