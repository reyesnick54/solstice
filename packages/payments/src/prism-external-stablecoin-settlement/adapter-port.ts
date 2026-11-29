import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { Money } from '../../../money/src/money.ts';
import type {
  FinancialRailAdapter,
  FinalityEvidence,
  FundingInstructionValidation,
  PayoutDestinationValidation,
  ProviderHealth,
  ReconciliationRecord,
  TransactionStatus,
} from '../prism-universal-rail/adapter-port.ts';
import type { FinancialRailQuote, OperationResult } from '../prism-universal-rail/types.ts';

import type { ApprovedSettlementInstrument } from './instrument-config.ts';

export type SupportedSettlementInstrumentSummary = {
  readonly instrumentKey: string;
  readonly issuerIdentity: string;
  readonly externalNetworkId: string;
  readonly contractIdentifier: string | null;
  readonly tokenDenomination: string;
  readonly fiatPayoutCurrencies: readonly CurrencyCode[];
};

export type FiatFundingInstruction = {
  readonly method: 'BANK_ACCOUNT' | 'WIRE' | 'INSTITUTIONAL_ACCOUNT';
  readonly accountRef: string;
  readonly currency: CurrencyCode;
  readonly referenceCode: string;
};

export type StablecoinFundingInstruction = {
  readonly instrumentKey: string;
  readonly depositAddressRef: string;
  readonly memoOrTag: string | null;
  readonly expectedAmount: Money;
};

export type FiatConversionQuoteRequest = {
  readonly instrumentKey: string;
  readonly sourceAmount: Money;
  readonly destinationCurrency: CurrencyCode;
  readonly indicativeOnly: boolean;
};

export type SettlementRouteQuoteRequest = {
  readonly instrumentKey: string;
  readonly sourceAmount: Money;
  readonly destinationCurrency: CurrencyCode;
  readonly payoutMethod: string;
};

export type ExternalTransactionVerificationInput = {
  readonly instrumentKey: string;
  readonly externalTransactionRef: string;
  readonly observedAmount: Money;
  readonly blockOrSequence: string | null;
};

export type ExternalTransactionVerificationResult = {
  readonly verified: boolean;
  readonly providerAuthenticated: boolean;
  readonly contractMatchesRegistry: boolean;
  readonly reasons: readonly string[];
};

export type FiatConversionConfirmation = {
  readonly conversionId: string;
  readonly fiatAmount: Money;
  readonly feesMinor: bigint;
  readonly confirmedAt: UtcInstant;
  readonly providerReference: string;
};

/**
 * Canonical external stablecoin settlement adapter.
 * Extends the universal FinancialRailAdapter with stablecoin-specific settlement operations.
 */
export type ExternalStablecoinSettlementAdapter = FinancialRailAdapter & {
  readonly providerId: string;
  discoverCapabilities(): OperationResult<{
    readonly instruments: readonly SupportedSettlementInstrumentSummary[];
    readonly fiatFundingSupported: boolean;
    readonly stablecoinFundingSupported: boolean;
    readonly refundSupported: boolean;
    readonly returnSupported: boolean;
  }>;
  listSupportedSettlementInstruments(): readonly SupportedSettlementInstrumentSummary[];
  getFiatFundingInstructions(input: {
    readonly principalRef: string;
    readonly currency: CurrencyCode;
    readonly amount: Money;
  }): OperationResult<readonly FiatFundingInstruction[]>;
  getStablecoinFundingInstructions(input: {
    readonly instrumentKey: string;
    readonly principalRef: string;
    readonly amount: Money;
  }): OperationResult<StablecoinFundingInstruction>;
  requestFiatConversionQuotation(
    request: FiatConversionQuoteRequest,
  ): Promise<OperationResult<FinancialRailQuote>>;
  requestSettlementRouteQuotation(
    request: SettlementRouteQuoteRequest,
  ): Promise<OperationResult<FinancialRailQuote>>;
  verifyExternalTransaction(
    input: ExternalTransactionVerificationInput,
  ): Promise<OperationResult<ExternalTransactionVerificationResult>>;
  confirmFiatConversion(
    transactionId: string,
    conversionId: string,
  ): Promise<OperationResult<FiatConversionConfirmation>>;
  resolveInstrument(instrumentKey: string): ApprovedSettlementInstrument | null;
  retrieveSettlementStatus(transactionId: string): Promise<OperationResult<TransactionStatus>>;
  retrieveFinalityEvidence(transactionId: string): Promise<OperationResult<FinalityEvidence>>;
  retrieveReconciliationRecords(
    transactionId: string,
  ): Promise<OperationResult<readonly ReconciliationRecord[]>>;
  retrieveProviderHealth(): OperationResult<ProviderHealth>;
  validateFiatFundingInstructions(input: {
    readonly accountRef: string;
    readonly method: string;
    readonly amount: Money;
  }): FundingInstructionValidation;
  validateStablecoinFundingInstructions(input: {
    readonly instrumentKey: string;
    readonly depositAddressRef: string;
    readonly amount: Money;
  }): FundingInstructionValidation;
  validatePayoutDestination(input: {
    readonly destinationRef: string;
    readonly method: string;
    readonly amount: Money;
  }): PayoutDestinationValidation;
  ingestAuthenticatedProviderEvent(input: {
    readonly idempotencyKey: string;
    readonly transactionId: string;
    readonly instrumentKey: string;
    readonly externalTransactionRef: string;
    readonly contractIdentifier: string;
    readonly networkId: string;
  }): Promise<OperationResult<{ readonly duplicate: boolean }>>;
};

export type { OperationResult };