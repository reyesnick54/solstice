import type { MerchantFundingComposition, MerchantRefundRecord } from './types.ts';

export function buildMerchantRefund(input: {
  readonly paymentIntentId: string;
  readonly composition: MerchantFundingComposition;
  readonly refundMinor: bigint;
  readonly currency: string;
  readonly reason: string;
  readonly now: string;
}): MerchantRefundRecord {
  const allocations = input.composition.components.map((component) =>
    Object.freeze({
      componentId: component.componentId,
      amountMinor: (input.refundMinor * component.amountMinor) / input.composition.totalMinor,
      accountingBucket: component.accountingBucket,
      repurchaseNativeAsset: false as const,
    }),
  );
  return Object.freeze({
    refundId: `ref:${input.paymentIntentId}:${input.now}`,
    paymentIntentId: input.paymentIntentId,
    reason: input.reason,
    totalRefundMinor: input.refundMinor,
    currency: input.currency,
    allocations: Object.freeze(allocations),
    issuedAt: input.now,
  });
}