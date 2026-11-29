import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { CustomerId } from '../../../domain/src/customer.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { BeneficiaryId } from '../ids.ts';
import type { PRISM_NATIVE_OFF_RAMP_SCHEMA } from './constants.ts';

export const NATIVE_OFF_RAMP_SALE_STATUSES = [
  'CREATED',
  'ELIGIBILITY_VERIFIED',
  'QUOTED',
  'AUTHORIZED',
  'ASSET_RESERVED',
  'ORDER_SUBMITTED',
  'PARTIALLY_FILLED',
  'FILLED',
  'SETTLEMENT_PENDING',
  'FIAT_PROCEEDS_AVAILABLE',
  'RECONCILED',
  'CANCELLED',
  'EXPIRED',
  'EXCEPTION',
] as const;
export type NativeOffRampSaleStatus = (typeof NATIVE_OFF_RAMP_SALE_STATUSES)[number];

export const NATIVE_OFF_RAMP_WITHDRAWAL_STATUSES = [
  'CREATED',
  'QUOTED',
  'AUTHORIZED',
  'SUBMITTED',
  'PENDING',
  'FINALIZED',
  'RECONCILED',
  'REJECTED',
  'RETURNED',
  'EXCEPTION',
  'CANCELLED',
  'EXPIRED',
] as const;
export type NativeOffRampWithdrawalStatus = (typeof NATIVE_OFF_RAMP_WITHDRAWAL_STATUSES)[number];

export const OFF_RAMP_ORDER_KINDS = ['MARKET', 'LIMIT', 'RFQ'] as const;
export type OffRampOrderKind = (typeof OFF_RAMP_ORDER_KINDS)[number];

export const OFF_RAMP_PAYOUT_ROUTES = [
  'DOMESTIC_BANK',
  'INTERNATIONAL_BANK',
  'REGULATED_REMITTANCE',
  'INSTITUTIONAL_PAYMENT_PROVIDER',
  'EXTERNAL_STABLECOIN_FIAT_BRIDGE',
] as const;
export type OffRampPayoutRoute = (typeof OFF_RAMP_PAYOUT_ROUTES)[number];

export type NativeAssetSaleIntent = {
  readonly schema: typeof PRISM_NATIVE_OFF_RAMP_SCHEMA;
  readonly saleId: string;
  readonly authorizedPrincipal: CustomerId;
  readonly sourceWalletRef: string;
  readonly nativeAssetId: 'SUNREY_COIN' | 'MOONREY_COIN';
  readonly nativeQuantity: bigint;
  readonly settlementCurrency: CurrencyCode;
  readonly minimumFiatProceedsMinor: bigint;
  readonly maximumFeesMinor: bigint;
  readonly maximumSlippageBps: number;
  readonly quoteReference: string | null;
  readonly authorizationEvidenceRef: string | null;
  readonly policyRef: string;
  readonly expiresAt: UtcInstant;
  readonly idempotencyKey: string;
  readonly orderKind: OffRampOrderKind;
  readonly limitPriceUnits: bigint | null;
  readonly requireFullFill: boolean;
};

export type FiatWithdrawalIntent = {
  readonly schema: typeof PRISM_NATIVE_OFF_RAMP_SCHEMA;
  readonly withdrawalId: string;
  readonly authorizedPrincipal: CustomerId;
  readonly sourceFiatAccountRef: string;
  readonly availableWithdrawalMinor: bigint;
  readonly currency: CurrencyCode;
  readonly verifiedBeneficiaryId: BeneficiaryId;
  readonly beneficiaryFingerprint: string;
  readonly destinationAccountRef: string;
  readonly payoutRoute: OffRampPayoutRoute;
  readonly payoutQuoteRef: string | null;
  readonly applicableFeesMinor: bigint;
  readonly complianceEvidenceRefs: readonly string[];
  readonly authorizationReference: string | null;
  readonly saleAuthorizationRef: string | null;
  readonly expiresAt: UtcInstant;
  readonly idempotencyKey: string;
};

export type OffRampSaleRecord = {
  readonly intent: NativeAssetSaleIntent;
  readonly status: NativeOffRampSaleStatus;
  readonly createdAt: UtcInstant;
  readonly updatedAt: UtcInstant;
  readonly reservationId: string | null;
  readonly exchangeOrderId: string | null;
  readonly executedQuantity: bigint;
  readonly grossProceedsMinor: bigint;
  readonly exchangeFeesMinor: bigint;
  readonly netProceedsMinor: bigint;
  readonly averagePriceUnits: bigint | null;
  readonly disclosureRef: string | null;
  readonly proceedsAccountRef: string | null;
  readonly reconciliationRef: string | null;
  readonly exceptionCode: string | null;
};

export type OffRampWithdrawalRecord = {
  readonly intent: FiatWithdrawalIntent;
  readonly status: NativeOffRampWithdrawalStatus;
  readonly createdAt: UtcInstant;
  readonly updatedAt: UtcInstant;
  readonly railId: string | null;
  readonly providerOperationRef: string | null;
  readonly netPayoutMinor: bigint;
  readonly paymentFeesMinor: bigint;
  readonly fxFeesMinor: bigint;
  readonly capsuleCommitmentId: string | null;
  readonly atlasCertificateRef: string | null;
  readonly disclosureRef: string | null;
  readonly exceptionCode: string | null;
};

export type OffRampSaleQuote = {
  readonly quoteId: string;
  readonly saleId: string;
  readonly classification: 'INDICATIVE' | 'EXECUTABLE';
  readonly nativeAssetId: NativeAssetSaleIntent['nativeAssetId'];
  readonly nativeQuantity: bigint;
  readonly settlementCurrency: CurrencyCode;
  readonly indicativePriceUnits: bigint | null;
  readonly estimatedGrossMinor: bigint | null;
  readonly estimatedExchangeFeesMinor: bigint;
  readonly estimatedNetMinor: bigint | null;
  readonly expiresAt: UtcInstant;
  readonly liquidityWarning: string | null;
  readonly noFixedRedemption: true;
};

export type OffRampWithdrawalQuote = {
  readonly quoteId: string;
  readonly withdrawalId: string;
  readonly currency: CurrencyCode;
  readonly amountMinor: bigint;
  readonly estimatedNetPayoutMinor: bigint;
  readonly paymentFeesMinor: bigint;
  readonly fxFeesMinor: bigint;
  readonly payoutRoute: OffRampPayoutRoute;
  readonly railId: string;
  readonly estimatedSettlementSeconds: number;
  readonly expiresAt: UtcInstant;
};

export type OffRampCustomerDisclosure = {
  readonly disclosureId: string;
  readonly kind: 'SALE' | 'WITHDRAWAL';
  readonly executedSalePriceUnits: bigint | null;
  readonly nativeQuantitySold: bigint | null;
  readonly grossFiatProceedsMinor: bigint | null;
  readonly exchangeFeesMinor: bigint | null;
  readonly paymentFeesMinor: bigint | null;
  readonly fxFeesMinor: bigint | null;
  readonly netExpectedPayoutMinor: bigint;
  readonly estimatedSettlementSeconds: number | null;
  readonly statusLabel: string;
  readonly noGuaranteedRedemptionPrice: true;
};