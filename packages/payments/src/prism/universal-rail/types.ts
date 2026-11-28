/**
 * SFF3-020 — PRISM Universal Financial Rail Adapter shared types.
 * Simulation only. Provider confirmation is never ledger authority.
 */

import type { CurrencyCode } from '../../../../domain/src/currency.ts';
import type { LegalEntityId } from '../../../../domain/src/legal-entity.ts';
import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { Money } from '../../../../money/src/money.ts';

export const PRISM_UNIVERSAL_RAIL_SCHEMA = 'sunrey.sff3.prism.universal-rail.v1' as const;
export const FINANCIAL_RAIL_REGISTRY_VERSION = 'prism.financial-rail-registry.v1' as const;

export const FINANCIAL_RAIL_CLASSIFICATIONS = [
  'DOMESTIC_BANK_TRANSFER',
  'INTERNATIONAL_BANK_TRANSFER',
  'REAL_TIME_PAYMENT_NETWORK',
  'ACH_LIKE_PAYMENT_RAIL',
  'SEPA_LIKE_PAYMENT_RAIL',
  'CARD_FUNDING_PROVIDER',
  'REGULATED_REMITTANCE_PROVIDER',
  'FX_SETTLEMENT_PROVIDER',
  'INSTITUTIONAL_TREASURY_TRANSFER',
  'EXTERNAL_STABLECOIN_SETTLEMENT_PROVIDER',
  'MERCHANT_PAYOUT_PROVIDER',
] as const;
export type FinancialRailClassification = (typeof FINANCIAL_RAIL_CLASSIFICATIONS)[number];

export const FUNDING_METHODS = ['BANK_ACCOUNT', 'CARD', 'WALLET', 'STABLECOIN_PROVIDER', 'INSTITUTIONAL_ACCOUNT'] as const;
export type FundingMethod = (typeof FUNDING_METHODS)[number];

export const PAYOUT_METHODS = ['BANK_ACCOUNT', 'CARD', 'WALLET', 'MERCHANT_ACCOUNT'] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number];

export const SETTLEMENT_INSTRUMENTS = ['FIAT', 'PROVIDER_SETTLEMENT_TOKEN', 'CORRESPONDENT_CREDIT'] as const;
export type SettlementInstrument = (typeof SETTLEMENT_INSTRUMENTS)[number];

export const SECURITY_QUALIFICATION_STATUSES = ['UNQUALIFIED', 'SANDBOX', 'CERTIFIED', 'PRODUCTION_CANDIDATE'] as const;
export type SecurityQualificationStatus = (typeof SECURITY_QUALIFICATION_STATUSES)[number];

export const PRODUCTION_ACTIVATION_STATUSES = ['INACTIVE', 'SIMULATION_ONLY', 'SANDBOX_READY'] as const;
export type ProductionActivationStatus = (typeof PRODUCTION_ACTIVATION_STATUSES)[number];

export const FINANCIAL_RAIL_RESPONSE_CLASSIFICATIONS = [
  'ACCEPTED',
  'REJECTED',
  'PENDING',
  'REQUIRES_ACTION',
  'FUNDING_PENDING',
  'SUBMITTED',
  'PROVISIONALLY_SETTLED',
  'FINALIZED',
  'RETURNED',
  'REFUNDED',
  'UNKNOWN',
  'UNAVAILABLE',
] as const;
export type FinancialRailResponseClassification = (typeof FINANCIAL_RAIL_RESPONSE_CLASSIFICATIONS)[number];

export const QUOTE_CLASSIFICATIONS = ['INDICATIVE', 'EXECUTABLE'] as const;
export type QuoteClassification = (typeof QUOTE_CLASSIFICATIONS)[number];

export type OperatingSchedule = {
  readonly timezone: 'UTC';
  readonly weekdaysUtc: readonly number[];
  readonly openHourUtc: number;
  readonly closeHourUtc: number;
};

export type FinalityCharacteristics = {
  readonly irreversibleAfter: 'NEVER' | 'PROVISIONAL' | 'FINAL';
  readonly provisionalWindowSeconds: number | null;
  readonly fundingReversible: boolean;
};

export type AmountBounds = {
  readonly minMinorUnits: bigint;
  readonly maxMinorUnits: bigint;
};

export type FinancialRailRecord = {
  readonly registryVersion: typeof FINANCIAL_RAIL_REGISTRY_VERSION;
  readonly railId: string;
  readonly providerId: string;
  readonly providerLegalEntityId: LegalEntityId;
  readonly classification: FinancialRailClassification;
  readonly supportedJurisdictions: readonly string[];
  readonly supportedCurrencies: readonly CurrencyCode[];
  readonly fundingMethods: readonly FundingMethod[];
  readonly payoutMethods: readonly PayoutMethod[];
  readonly settlementInstruments: readonly SettlementInstrument[];
  readonly amountBounds: AmountBounds;
  readonly operatingSchedule: OperatingSchedule;
  readonly expectedSettlementSeconds: number;
  readonly finality: FinalityCharacteristics;
  readonly cancellationSupported: boolean;
  readonly refundSupported: boolean;
  readonly requiredComplianceEvidence: readonly string[];
  readonly authenticationMechanisms: readonly string[];
  readonly securityQualification: SecurityQualificationStatus;
  readonly productionActivation: ProductionActivationStatus;
  readonly enabled: boolean;
};

export type FinancialRailQuote = {
  readonly quoteId: string;
  readonly sourceCurrency: CurrencyCode;
  readonly destinationCurrency: CurrencyCode;
  readonly sourceAmount: Money;
  readonly expectedDestinationAmount: Money;
  readonly guaranteedDestinationAmount: Money | null;
  readonly fxRateNumerator: bigint | null;
  readonly fxRateDenominator: bigint | null;
  readonly providerFeesMinor: bigint;
  readonly networkFeesMinor: bigint;
  readonly otherDisclosedCostsMinor: bigint;
  readonly estimatedSettlementSeconds: number;
  readonly expiresAt: UtcInstant;
  readonly availableLiquidityMinor: bigint | null;
  readonly providerReference: string;
  readonly classification: QuoteClassification;
};

export type FinancialRailInstruction = {
  readonly transactionId: string;
  readonly authorizedPrincipal: string;
  readonly sourceFinancialAccount: string;
  readonly destinationReference: string;
  readonly amount: Money;
  readonly currency: CurrencyCode;
  readonly quoteReference: string | null;
  readonly reservationReference: string | null;
  readonly complianceEvidenceRefs: readonly string[];
  readonly executionAuthorityId: string;
  readonly policyRef: string;
  readonly idempotencyKey: string;
  readonly correlationId: string;
};

export type UnsupportedOperation = {
  readonly ok: false;
  readonly code: 'UNSUPPORTED_OPERATION';
  readonly operation: string;
};

export type OperationResult<T> = { readonly ok: true; readonly value: T } | UnsupportedOperation;