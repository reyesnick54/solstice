import type { FiatSettlementConsideration } from './types.ts';
import { asCurrencyCode } from '@solstice/domain';

export type TreasurySeparationPlane = 'CUSTOMER' | 'CORPORATE_TREASURY' | 'EXTERNAL_PROVIDER_SETTLEMENT';

export type SeparationLedgerView = {
  readonly nativeMarketPriceRef: string | null;
  readonly fiatSettlementAmountMinor: bigint | null;
  readonly nativeIssuanceRef: string | null;
  readonly corporateTreasuryRef: string | null;
  readonly customerAssetRef: string;
  readonly externalProviderSettlementRef: string | null;
  readonly planesDistinct: true;
};

export function enforceEconomicSeparation(input: {
  readonly customerAssetRef: string;
  readonly nativeMarketPriceRef?: string | null;
  readonly fiatSettlementAmountMinor?: bigint | null;
  readonly nativeIssuanceRef?: string | null;
  readonly corporateTreasuryRef?: string | null;
  readonly externalProviderSettlementRef?: string | null;
}): SeparationLedgerView {
  const issuanceTouchesSupply = input.nativeIssuanceRef != null && input.nativeIssuanceRef.length > 0;
  const fiatSettlesTrade = input.fiatSettlementAmountMinor != null;
  if (fiatSettlesTrade && issuanceTouchesSupply) {
    throw new Error('fiat settlement must not share issuance ref with native supply mutation');
  }
  if (input.corporateTreasuryRef && input.customerAssetRef === input.corporateTreasuryRef) {
    throw new Error('corporate treasury must not alias customer assets');
  }
  return Object.freeze({
    nativeMarketPriceRef: input.nativeMarketPriceRef ?? null,
    fiatSettlementAmountMinor: input.fiatSettlementAmountMinor ?? null,
    nativeIssuanceRef: input.nativeIssuanceRef ?? null,
    corporateTreasuryRef: input.corporateTreasuryRef ?? null,
    customerAssetRef: input.customerAssetRef,
    externalProviderSettlementRef: input.externalProviderSettlementRef ?? null,
    planesDistinct: true,
  });
}

export function fiatSettlementConsideration(code: string): FiatSettlementConsideration {
  return Object.freeze({
    classification: 'FIAT_ACCOUNTING_CURRENCY',
    currencyCode: asCurrencyCode(code),
    settlesNativeTrade: true,
    mintsNativeAsset: false,
    altersNativeSupply: false,
  });
}