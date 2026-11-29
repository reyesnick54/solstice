import type { RefundAndReturnInstruction } from './types.ts';

export type SourceAwareRefundOutcome = {
  readonly returnVehicle: 'ORIGINAL_FUNDING_CLASS' | 'FIAT_EQUIVALENT' | 'COMPENSATION_ONLY';
  readonly nativeTokenQuantityReturn: bigint | null;
  readonly fiatRefundMinor: bigint;
  readonly preservesFundingClassification: boolean;
  readonly notes: string;
};

/**
 * Source-aware refund policy: a native sale followed by a purchase does not entitle
 * return of the original native token quantity on refund.
 */
export function evaluateSourceAwareRefund(instruction: RefundAndReturnInstruction): SourceAwareRefundOutcome {
  const { originalFundingSource, eligibleRefundAmountMinor, applicableFeesMinor } = instruction;
  const netFiat = eligibleRefundAmountMinor - applicableFeesMinor;

  if (originalFundingSource.sourceClass === 'NATIVE_SALE_PROCEEDS' && originalFundingSource.nativeAssetInvolved) {
    return Object.freeze({
      returnVehicle: 'FIAT_EQUIVALENT',
      nativeTokenQuantityReturn: null,
      fiatRefundMinor: netFiat > 0n ? netFiat : 0n,
      preservesFundingClassification: true,
      notes:
        'Proceeds-class refund returns fiat equivalent of eligible amount; prior native units are not re-issued.',
    });
  }

  if (originalFundingSource.sourceClass === 'EXTERNAL_STABLECOIN') {
    return Object.freeze({
      returnVehicle: 'ORIGINAL_FUNDING_CLASS',
      nativeTokenQuantityReturn: null,
      fiatRefundMinor: netFiat > 0n ? netFiat : 0n,
      preservesFundingClassification: true,
      notes: 'Stablecoin-funded leg refunds through fiat settlement rail matching admission class.',
    });
  }

  return Object.freeze({
    returnVehicle:
      instruction.refundReason === 'AUTHORIZED_COMPENSATING_TRANSACTION' ? 'COMPENSATION_ONLY' : 'ORIGINAL_FUNDING_CLASS',
    nativeTokenQuantityReturn: null,
    fiatRefundMinor: netFiat > 0n ? netFiat : 0n,
    preservesFundingClassification: true,
    notes: 'Default source-class preserving refund path.',
  });
}