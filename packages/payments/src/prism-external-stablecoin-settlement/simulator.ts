import type { CurrencyCode } from '../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import { unsupported } from '../prism-universal-rail/adapter-port.ts';
import type {
  FinancialRailCapabilities,
  FundingInstructionValidation,
  PayoutDestinationValidation,
  QuotationRequest,
  TransactionStatus,
} from '../prism-universal-rail/adapter-port.ts';
import type {
  FinancialRailInstruction,
  FinancialRailQuote,
  FinancialRailRecord,
  OperationResult,
} from '../prism-universal-rail/types.ts';
import { SimulatedFinancialRailAdapter } from '../prism-universal-rail/simulated-adapter.ts';

import type {
  ExternalStablecoinSettlementAdapter,
  ExternalTransactionVerificationInput,
  ExternalTransactionVerificationResult,
  FiatConversionConfirmation,
  FiatConversionQuoteRequest,
  FiatFundingInstruction,
  SettlementRouteQuoteRequest,
  StablecoinFundingInstruction,
  SupportedSettlementInstrumentSummary,
} from './adapter-port.ts';
import {
  approvedSettlementInstrumentRegistry,
  findApprovedInstrument,
  instrumentUsable,
} from './instrument-config.ts';
import { confirmationsSatisfied, finalityPolicyFor } from './finality-policies.ts';

export type StablecoinSimulatorBehavior =
  | 'USD_STABLECOIN_SUCCESS'
  | 'EUR_STABLECOIN_SUCCESS'
  | 'DELAYED_SETTLEMENT'
  | 'EXTERNAL_TX_FAILURE'
  | 'DEPEG_RESTRICT'
  | 'PROVIDER_INSOLVENCY'
  | 'WRONG_CONTRACT'
  | 'DUPLICATE_NOTIFICATION'
  | 'DISPUTED_REVERSIBLE';

type SimTx = {
  readonly status: TransactionStatus;
  readonly instrumentKey: string;
  readonly externalRef: string | null;
  readonly confirmations: number;
  readonly providerAuthenticated: boolean;
};

export class StablecoinSettlementProviderSimulator
  extends SimulatedFinancialRailAdapter
  implements ExternalStablecoinSettlementAdapter
{
  readonly providerId: string;
  private simBehavior: StablecoinSimulatorBehavior = 'USD_STABLECOIN_SUCCESS';
  private readonly registry = approvedSettlementInstrumentRegistry();
  private readonly stablecoinTx = new Map<string, SimTx>();
  private readonly notified = new Set<string>();
  private readonly clock: () => UtcInstant;

  constructor(rail: FinancialRailRecord, now: () => UtcInstant) {
    super(rail, now);
    this.providerId = rail.providerId;
    this.clock = now;
  }

  setStablecoinBehavior(behavior: StablecoinSimulatorBehavior): void {
    this.simBehavior = behavior;
    if (behavior === 'DEPEG_RESTRICT' || behavior === 'PROVIDER_INSOLVENCY' || behavior === 'EXTERNAL_TX_FAILURE') {
      super.setBehavior('PROVIDER_OUTAGE');
    } else if (behavior === 'USD_STABLECOIN_SUCCESS' || behavior === 'EUR_STABLECOIN_SUCCESS') {
      super.setBehavior('STABLECOIN_FIAT_CONFIRMED');
    } else {
      super.setBehavior('SUCCESS');
    }
  }

  discoverCapabilities() {
    const instruments = this.listSupportedSettlementInstruments();
    return {
      ok: true as const,
      value: Object.freeze({
        instruments,
        fiatFundingSupported: true,
        stablecoinFundingSupported: this.simBehavior !== 'PROVIDER_INSOLVENCY',
        refundSupported: false,
        returnSupported: this.simBehavior === 'DISPUTED_REVERSIBLE',
      }),
    };
  }

  listSupportedSettlementInstruments(): readonly SupportedSettlementInstrumentSummary[] {
    return Object.freeze(
      this.registry
        .filter((row) => row.supportedProviderId === this.providerId || this.providerId === 'prism-settlement-sim')
        .filter(instrumentUsable)
        .map((row) =>
          Object.freeze({
            instrumentKey: row.instrumentKey,
            issuerIdentity: row.issuerIdentity,
            externalNetworkId: row.externalNetworkId,
            contractIdentifier: row.contractIdentifier,
            tokenDenomination: row.tokenDenomination,
            fiatPayoutCurrencies: Object.freeze([row.tokenDenomination === 'EUR' ? 'EUR' : 'USD'] as CurrencyCode[]),
          }),
        ),
    );
  }

  resolveInstrument(instrumentKey: string) {
    return findApprovedInstrument(this.registry, instrumentKey) ?? null;
  }

  getFiatFundingInstructions(input: {
    readonly principalRef: string;
    readonly currency: CurrencyCode;
    readonly amount: Money;
  }): OperationResult<readonly FiatFundingInstruction[]> {
    if (!input.principalRef.trim()) {
      return { ok: false, code: 'UNSUPPORTED_OPERATION', operation: 'getFiatFundingInstructions' };
    }
    return {
      ok: true,
      value: Object.freeze([
        Object.freeze({
          method: 'BANK_ACCOUNT' as const,
          accountRef: `sim-fiat-${input.principalRef}`,
          currency: input.currency,
          referenceCode: `PRISM-SIM-${input.amount.minorUnits}`,
        }),
      ]),
    };
  }

  getStablecoinFundingInstructions(input: {
    readonly instrumentKey: string;
    readonly principalRef: string;
    readonly amount: Money;
  }): OperationResult<StablecoinFundingInstruction> {
    const instrument = this.resolveInstrument(input.instrumentKey);
    if (!instrument || !instrumentUsable(instrument)) {
      return { ok: false, code: 'UNSUPPORTED_OPERATION', operation: 'getStablecoinFundingInstructions' };
    }
    return {
      ok: true,
      value: Object.freeze({
        instrumentKey: instrument.instrumentKey,
        depositAddressRef: `sim-deposit://${instrument.externalNetworkId}/${instrument.instrumentKey}`,
        memoOrTag: input.principalRef.slice(0, 32),
        expectedAmount: input.amount,
      }),
    };
  }

  async requestFiatConversionQuotation(
    request: FiatConversionQuoteRequest,
  ): Promise<OperationResult<FinancialRailQuote>> {
    const base: QuotationRequest = {
      railId: this.railId,
      sourceAmount: request.sourceAmount,
      destinationCurrency: request.destinationCurrency,
      indicativeOnly: request.indicativeOnly,
    };
    const quote = await super.requestQuotation(base);
    if (!quote.ok) {
      return quote;
    }
    if (this.simBehavior === 'DEPEG_RESTRICT') {
      return {
        ok: true,
        value: Object.freeze({
          ...quote.value,
          providerFeesMinor: quote.value.providerFeesMinor + 500n,
          classification: 'INDICATIVE' as const,
        }),
      };
    }
    return quote;
  }

  async requestSettlementRouteQuotation(
    request: SettlementRouteQuoteRequest,
  ): Promise<OperationResult<FinancialRailQuote>> {
    return this.requestFiatConversionQuotation({
      instrumentKey: request.instrumentKey,
      sourceAmount: request.sourceAmount,
      destinationCurrency: request.destinationCurrency,
      indicativeOnly: false,
    });
  }

  async verifyExternalTransaction(
    input: ExternalTransactionVerificationInput,
  ): Promise<OperationResult<ExternalTransactionVerificationResult>> {
    const instrument = this.resolveInstrument(input.instrumentKey);
    if (!instrument) {
      return {
        ok: true,
        value: Object.freeze({
          verified: false,
          providerAuthenticated: false,
          contractMatchesRegistry: false,
          reasons: Object.freeze(['instrument_not_found']),
        }),
      };
    }
    if (this.simBehavior === 'WRONG_CONTRACT') {
      return {
        ok: true,
        value: Object.freeze({
          verified: false,
          providerAuthenticated: true,
          contractMatchesRegistry: false,
          reasons: Object.freeze(['contract_mismatch']),
        }),
      };
    }
    if (this.simBehavior === 'EXTERNAL_TX_FAILURE' || this.simBehavior === 'PROVIDER_INSOLVENCY') {
      return {
        ok: true,
        value: Object.freeze({
          verified: false,
          providerAuthenticated: false,
          contractMatchesRegistry: true,
          reasons: Object.freeze(['provider_unavailable']),
        }),
      };
    }
    const policy = finalityPolicyFor(instrument.supportedProviderId, instrument.externalNetworkId);
    const confirmations = this.simBehavior === 'DELAYED_SETTLEMENT' ? 1 : policy?.requiredConfirmations ?? 12;
    const verified = policy ? confirmationsSatisfied(policy, confirmations) : confirmations >= 12;
    return {
      ok: true,
      value: Object.freeze({
        verified,
        providerAuthenticated: true,
        contractMatchesRegistry: true,
        reasons: verified ? Object.freeze([]) : Object.freeze(['finality_pending']),
      }),
    };
  }

  async confirmFiatConversion(
    transactionId: string,
    conversionId: string,
  ): Promise<OperationResult<FiatConversionConfirmation>> {
    if (this.simBehavior === 'EXTERNAL_TX_FAILURE' || this.simBehavior === 'PROVIDER_INSOLVENCY') {
      return unsupported('confirmFiatConversion');
    }
    const currency = (this.simBehavior === 'EUR_STABLECOIN_SUCCESS' ? 'EUR' : 'USD') as CurrencyCode;
    return {
      ok: true,
      value: Object.freeze({
        conversionId,
        fiatAmount: Money.fromMinorUnits(100_00n, currency),
        feesMinor: 50n,
        confirmedAt: asUtcInstant(this.clock()),
        providerReference: `${this.providerId}/conversion/${transactionId}`,
      }),
    };
  }

  override async initiateAuthorizedFunding(
    instruction: FinancialRailInstruction,
  ): Promise<OperationResult<TransactionStatus>> {
    const init = await super.initiateAuthorizedFunding(instruction);
    if (!init.ok) {
      return init;
    }
    const instrumentRef = instruction.complianceEvidenceRefs.find((row: string) => row.startsWith('instrument:'));
    const externalRef = instruction.complianceEvidenceRefs.find((row: string) => row.startsWith('ext:'));
    const instrumentKey = instrumentRef?.slice('instrument:'.length) ?? '';
    this.stablecoinTx.set(instruction.transactionId, {
      status: init.value,
      instrumentKey,
      externalRef: externalRef?.slice('ext:'.length) ?? null,
      confirmations: this.simBehavior === 'DELAYED_SETTLEMENT' ? 2 : 20,
      providerAuthenticated: this.simBehavior !== 'EXTERNAL_TX_FAILURE',
    });
    return init;
  }

  async ingestAuthenticatedProviderEvent(input: {
    readonly idempotencyKey: string;
    readonly transactionId: string;
    readonly instrumentKey: string;
    readonly externalTransactionRef: string;
    readonly contractIdentifier: string;
    readonly networkId: string;
  }): Promise<OperationResult<{ readonly duplicate: boolean }>> {
    if (this.simBehavior === 'DUPLICATE_NOTIFICATION') {
      const dup = this.notified.has(input.idempotencyKey);
      this.notified.add(input.idempotencyKey);
      return { ok: true, value: { duplicate: dup } };
    }
    const instrument = findApprovedInstrument(this.registry, input.instrumentKey);
    if (
      !instrument ||
      instrument.externalNetworkId !== input.networkId ||
      instrument.contractIdentifier !== input.contractIdentifier
    ) {
      return { ok: false, code: 'UNSUPPORTED_OPERATION', operation: 'ingestAuthenticatedProviderEvent' };
    }
    this.notified.add(input.idempotencyKey);
    const row = this.stablecoinTx.get(input.transactionId);
    if (row) {
      this.stablecoinTx.set(input.transactionId, {
        ...row,
        externalRef: input.externalTransactionRef,
        providerAuthenticated: true,
      });
    }
    return { ok: true, value: { duplicate: false } };
  }

  retrieveSettlementStatus(transactionId: string) {
    return this.retrieveTransactionStatus(transactionId);
  }

  validateStablecoinFundingInstructions(input: {
    readonly instrumentKey: string;
    readonly depositAddressRef: string;
    readonly amount: Money;
  }): FundingInstructionValidation {
    const instrument = this.resolveInstrument(input.instrumentKey);
    if (!instrument) {
      return { valid: false, reasons: ['unknown_instrument'] };
    }
    if (!input.depositAddressRef.trim()) {
      return { valid: false, reasons: ['missing_deposit_address'] };
    }
    if (input.amount.minorUnits < instrument.operationalLimits.minExternalMinor) {
      return { valid: false, reasons: ['below_minimum'] };
    }
    if (input.amount.minorUnits > instrument.operationalLimits.maxExternalMinor) {
      return { valid: false, reasons: ['above_maximum'] };
    }
    return { valid: true, reasons: [] };
  }

  validateFiatFundingInstructions(input: {
    readonly accountRef: string;
    readonly method: string;
    readonly amount: Money;
  }): FundingInstructionValidation {
    return super.validateFundingInstructions(input);
  }

  override validatePayoutDestination(input: {
    readonly destinationRef: string;
    readonly method: string;
    readonly amount: Money;
  }): PayoutDestinationValidation {
    return super.validatePayoutDestination(input);
  }

  override getCapabilities(): FinancialRailCapabilities {
    return super.getCapabilities();
  }
}