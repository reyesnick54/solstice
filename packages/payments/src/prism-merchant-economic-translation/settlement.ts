import { createHash } from 'node:crypto';

import type { MerchantFundingComposition, MerchantPaymentIntent, MerchantSettlementCertificate, MerchantRegistryEntry } from './types.ts';
import { resolveVerifiedPayoutDestination } from './registry.ts';

function atlasConditionalCapsuleCommitmentId(settlementId: string, selectedOptionId: string): string {
  return createHash('sha256').update(`atlas:conditional:${settlementId}:${selectedOptionId}`).digest('hex');
}

export type MerchantSettlementPlan = {
  readonly settlementRouteRef: string;
  readonly escCapsuleRef: string;
  readonly atlasConditionalSettlementRef: string;
  readonly payoutDestinationRef: string;
  readonly settlementCurrency: string;
  readonly grossMinor: bigint;
  readonly conditionalRelease: boolean;
  readonly externalStablecoinRail: boolean;
};

export function planMerchantSettlement(input: {
  readonly intent: MerchantPaymentIntent;
  readonly composition: MerchantFundingComposition;
  readonly merchant: MerchantRegistryEntry;
  readonly now: string;
}): { readonly plan: MerchantSettlementPlan | null; readonly code?: string; readonly message?: string } {
  const destination = resolveVerifiedPayoutDestination(input.merchant, input.intent.payoutDestinationId);
  if (!destination) {
    return { plan: null, code: 'PAYOUT_DESTINATION_UNVERIFIED', message: 'Payout destination not verified' };
  }
  if (destination.currency !== input.intent.currency) {
    return {
      plan: null,
      code: 'SETTLEMENT_CURRENCY_MISMATCH',
      message: 'Merchant must receive contractually agreed settlement currency',
    };
  }

  const settlementId = `metl-settle:${input.intent.paymentIntentId}`;
  const selectedOptionId = `opt:${settlementId}:merchant-payout`;
  const conditionalCapsuleCommitmentId = atlasConditionalCapsuleCommitmentId(settlementId, selectedOptionId);
  const externalStablecoinRail = input.intent.settlementRouteRef.includes('EXTERNAL_STABLECOIN');

  const plan: MerchantSettlementPlan = Object.freeze({
    settlementRouteRef: input.intent.settlementRouteRef,
    escCapsuleRef: `esc:${settlementId}`,
    atlasConditionalSettlementRef: conditionalCapsuleCommitmentId,
    payoutDestinationRef: destination.accountRef,
    settlementCurrency: destination.currency,
    grossMinor: input.composition.totalMinor,
    conditionalRelease: true,
    externalStablecoinRail,
  });
  return { plan };
}

export function issueMerchantSettlementCertificate(input: {
  readonly plan: MerchantSettlementPlan;
  readonly intent: MerchantPaymentIntent;
  readonly deliveryEvidenceRefs: readonly string[];
  readonly deliveryVerified: boolean;
  readonly now: string;
}): { readonly certificate: MerchantSettlementCertificate | null; readonly blocked?: string } {
  if (input.plan.conditionalRelease && !input.deliveryVerified) {
    return { certificate: null, blocked: 'CONDITIONAL_SETTLEMENT_REQUIRES_VERIFIED_DELIVERY' };
  }
  const certificate: MerchantSettlementCertificate = Object.freeze({
    schemaVersion: 'prism.merchant-settlement-certificate.v1',
    certificateId: `msc:${input.intent.paymentIntentId}`,
    paymentIntentId: input.intent.paymentIntentId,
    merchantId: input.intent.merchantId,
    settlementCurrency: input.plan.settlementCurrency,
    settledAmountMinor: input.plan.grossMinor,
    escCapsuleRef: input.plan.escCapsuleRef,
    atlasConditionalSettlementRef: input.plan.atlasConditionalSettlementRef,
    deliveryEvidenceRefs: Object.freeze([...input.deliveryEvidenceRefs]),
    issuedAt: input.now,
    conditionalRelease: input.plan.conditionalRelease,
  });
  return { certificate };
}

export function detectPayoutDestinationDrift(input: {
  readonly authorizedDestinationId: string;
  readonly proposedDestinationId: string;
}): boolean {
  return input.authorizedDestinationId !== input.proposedDestinationId;
}