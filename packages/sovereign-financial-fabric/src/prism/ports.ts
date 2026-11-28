import type { Money } from '@solstice/money';
import type { Sff3CorrelationId } from '../correlation/index.ts';

/**
 * PRISM — settlement orchestration ports (types only).
 */

export type PrismPaymentRuntimePort = {
  readonly providerId: string;
  quoteSettlement(input: PrismSettlementQuoteRequest): Promise<PrismSettlementQuote>;
  submitSettlement(input: PrismSettlementSubmission): Promise<PrismSettlementReceipt>;
};

export type PrismSettlementQuoteRequest = {
  readonly correlationId: Sff3CorrelationId;
  readonly sourceAsset: string;
  readonly destinationAsset: string;
  readonly amount: Money;
  readonly rail: PrismSettlementRail;
};

export type PrismSettlementRail =
  | 'SIMULATED_FIAT_ACH'
  | 'SIMULATED_STABLECOIN'
  | 'SIMULATED_NATIVE_SUNREY'
  | 'SIMULATED_NATIVE_MOONREY';

export type PrismSettlementQuote = {
  readonly quoteRef: string;
  readonly expiresAt: string;
  readonly allInAmount: Money;
};

export type PrismSettlementSubmission = {
  readonly correlationId: Sff3CorrelationId;
  readonly quoteRef: string;
  readonly idempotencyKey: string;
};

export type PrismSettlementReceipt = {
  readonly settlementRef: string;
  readonly status: 'SUBMITTED' | 'FINALIZED' | 'EXCEPTION';
};

export type PrismExchangePort = {
  readonly correlationId: Sff3CorrelationId;
  convertFiatToNative(input: PrismFiatConversionRequest): Promise<PrismFiatConversionReceipt>;
};

export type PrismFiatConversionRequest = {
  readonly fiatAmount: Money;
  readonly nativeAsset: 'SUNREY' | 'MOONREY';
  readonly quoteRef: string;
};

export type PrismFiatConversionReceipt = {
  readonly conversionRef: string;
  readonly status: 'QUOTED' | 'SETTLED';
};

export type PrismCustodyPort = {
  readonly correlationId: Sff3CorrelationId;
  reserveCustodyBalance(input: {
    readonly asset: string;
    readonly amount: Money;
  }): Promise<{ reservationRef: string }>;
};