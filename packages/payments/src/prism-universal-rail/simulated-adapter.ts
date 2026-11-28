import type { CurrencyCode } from '../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import type {
  FinancialRailAdapter,
  FinancialRailCapabilities,
  FundingInstructionValidation,
  PayoutDestinationValidation,
  QuotationRequest,
  TransactionStatus,
} from './adapter-port.ts';
import { unsupported } from './adapter-port.ts';
import type {
  FinancialRailInstruction,
  FinancialRailQuote,
  FinancialRailRecord,
  OperationResult,
} from './types.ts';
import type {
  FinalityEvidence,
  LiquidityReservation,
  ReconciliationRecord,
} from './adapter-port.ts';

export type SimulatedRailBehavior =
  | 'SUCCESS'
  | 'TIMEOUT_AFTER_SUBMIT'
  | 'PROVIDER_OUTAGE'
  | 'CARD_REVERSIBLE'
  | 'FX_EXECUTABLE'
  | 'STABLECOIN_FIAT_CONFIRMED';

type TxState = {
  readonly status: TransactionStatus;
  readonly instruction: FinancialRailInstruction | null;
};

export class SimulatedFinancialRailAdapter implements FinancialRailAdapter {
  readonly railId: string;
  private readonly rail: FinancialRailRecord;
  private readonly now: () => UtcInstant;
  private behavior: SimulatedRailBehavior = 'SUCCESS';
  private readonly transactions = new Map<string, TxState>();
  private readonly idempotency = new Map<string, string>();

  constructor(rail: FinancialRailRecord, now: () => UtcInstant) {
    this.rail = rail;
    this.railId = rail.railId;
    this.now = now;
  }

  setBehavior(behavior: SimulatedRailBehavior): void {
    this.behavior = behavior;
  }

  getCapabilities(): FinancialRailCapabilities {
    return Object.freeze({
      rail: this.rail,
      liquidityReservationSupported: this.rail.classification === 'FX_SETTLEMENT_PROVIDER',
      cancellationSupported: this.rail.cancellationSupported,
      refundSupported: this.rail.refundSupported,
    });
  }

  getOperationalStatus() {
    if (this.behavior === 'PROVIDER_OUTAGE') {
      return { ok: true as const, value: { status: 'OUTAGE' as const } };
    }
    return { ok: true as const, value: { status: 'OPERATIONAL' as const } };
  }

  validateFundingInstructions(input: {
    readonly accountRef: string;
    readonly method: string;
    readonly amount: Money;
  }): FundingInstructionValidation {
    if (!input.accountRef.trim()) {
      return { valid: false, reasons: ['missing_account'] };
    }
    if (!this.rail.fundingMethods.includes(input.method as never)) {
      return { valid: false, reasons: ['method_not_supported'] };
    }
    return { valid: true, reasons: [] };
  }

  validatePayoutDestination(input: {
    readonly destinationRef: string;
    readonly method: string;
    readonly amount: Money;
  }): PayoutDestinationValidation {
    if (!input.destinationRef.trim()) {
      return { valid: false, reasons: ['missing_destination'] };
    }
    if (!this.rail.payoutMethods.includes(input.method as never)) {
      return { valid: false, reasons: ['payout_method_not_supported'] };
    }
    return { valid: true, reasons: [] };
  }

  async requestQuotation(request: QuotationRequest): Promise<OperationResult<FinancialRailQuote>> {
    if (this.behavior === 'PROVIDER_OUTAGE') {
      return { ok: false as const, code: 'UNSUPPORTED_OPERATION' as const, operation: 'requestQuotation' };
    }
    const isFx = this.rail.classification === 'FX_SETTLEMENT_PROVIDER';
    const destCurrency = request.destinationCurrency as CurrencyCode;
    const source = request.sourceAmount;
    let destMinor = source.minorUnits;
    let guaranteed: Money | null = null;
    let fxNum: bigint | null = null;
    let fxDen: bigint | null = null;
    if (isFx && source.currency === 'USD' && destCurrency === 'EUR') {
      fxNum = 92n;
      fxDen = 100n;
      destMinor = (source.minorUnits * fxNum) / fxDen;
      if (this.behavior === 'FX_EXECUTABLE') {
        guaranteed = Money.fromMinorUnits(destMinor, destCurrency);
      }
    }
    const quote: FinancialRailQuote = Object.freeze({
      quoteId: `q_${request.railId}_${String(source.minorUnits)}`,
      sourceCurrency: source.currency as CurrencyCode,
      destinationCurrency: destCurrency,
      sourceAmount: source,
      expectedDestinationAmount: Money.fromMinorUnits(destMinor, destCurrency),
      guaranteedDestinationAmount: guaranteed,
      fxRateNumerator: fxNum,
      fxRateDenominator: fxDen,
      providerFeesMinor: 25n,
      networkFeesMinor: 10n,
      otherDisclosedCostsMinor: 0n,
      estimatedSettlementSeconds: this.rail.expectedSettlementSeconds,
      expiresAt: asUtcInstant(new Date(Date.parse(this.now()) + 120_000).toISOString()),
      availableLiquidityMinor: 1_000_000_00n,
      providerReference: `${this.rail.providerId}/quote`,
      classification: this.behavior === 'FX_EXECUTABLE' || !request.indicativeOnly ? 'EXECUTABLE' : 'INDICATIVE',
    });
    return { ok: true as const, value: quote };
  }

  async requestLiquidityReservation(
    quoteId: string,
    amount: Money,
  ): Promise<OperationResult<LiquidityReservation>> {
    if (!this.getCapabilities().liquidityReservationSupported) {
      return unsupported('requestLiquidityReservation');
    }
    return {
      ok: true as const,
      value: Object.freeze({
        reservationId: `res_${quoteId}`,
        expiresAt: asUtcInstant(new Date(Date.parse(this.now()) + 300_000).toISOString()),
        reservedAmountMinor: amount.minorUnits,
      }),
    };
  }

  async initiateAuthorizedFunding(
    instruction: FinancialRailInstruction,
  ): Promise<OperationResult<TransactionStatus>> {
    return this.initiateInternal(instruction, 'FUNDING');
  }

  async initiateAuthorizedPayout(
    instruction: FinancialRailInstruction,
  ): Promise<OperationResult<TransactionStatus>> {
    return this.initiateInternal(instruction, 'PAYOUT');
  }

  private async initiateInternal(
    instruction: FinancialRailInstruction,
    leg: 'FUNDING' | 'PAYOUT',
  ): Promise<OperationResult<TransactionStatus>> {
    if (this.behavior === 'PROVIDER_OUTAGE') {
      return unsupported('initiate');
    }
    const existing = this.idempotency.get(instruction.idempotencyKey);
    if (existing) {
      const tx = this.transactions.get(existing);
      if (tx) {
        return { ok: true, value: tx.status };
      }
    }

    if (this.behavior === 'TIMEOUT_AFTER_SUBMIT') {
      const status: TransactionStatus = Object.freeze({
        transactionId: instruction.transactionId,
        classification: 'UNKNOWN',
        providerReference: `${this.rail.providerId}/${leg}/timeout`,
        updatedAt: this.now(),
      });
      this.transactions.set(instruction.transactionId, { status, instruction });
      this.idempotency.set(instruction.idempotencyKey, instruction.transactionId);
      return { ok: true, value: status };
    }

    let classification: TransactionStatus['classification'] = 'SUBMITTED';
    if (this.behavior === 'CARD_REVERSIBLE' && this.rail.classification === 'CARD_FUNDING_PROVIDER') {
      classification = 'FUNDING_PENDING';
    } else if (this.behavior === 'STABLECOIN_FIAT_CONFIRMED') {
      classification = 'FINALIZED';
    } else if (leg === 'PAYOUT') {
      classification = 'FINALIZED';
    } else {
      classification = 'ACCEPTED';
    }

    const status: TransactionStatus = Object.freeze({
      transactionId: instruction.transactionId,
      classification,
      providerReference: `${this.rail.providerId}/${leg}/${instruction.transactionId}`,
      updatedAt: this.now(),
    });
    this.transactions.set(instruction.transactionId, { status, instruction });
    this.idempotency.set(instruction.idempotencyKey, instruction.transactionId);
    return { ok: true, value: status };
  }

  async retrieveTransactionStatus(transactionId: string): Promise<OperationResult<TransactionStatus>> {
    const row = this.transactions.get(transactionId);
    if (!row) {
      return {
        ok: true as const,
        value: Object.freeze({
          transactionId,
          classification: 'UNKNOWN' as const,
          providerReference: 'not_found',
          updatedAt: this.now(),
        }),
      };
    }
    if (this.behavior === 'TIMEOUT_AFTER_SUBMIT' && row.status.classification === 'UNKNOWN') {
      return {
        ok: true as const,
        value: Object.freeze({
          ...row.status,
          classification: 'FINALIZED' as const,
          updatedAt: this.now(),
        }),
      };
    }
    if (this.behavior === 'CARD_REVERSIBLE' && row.status.classification === 'FUNDING_PENDING') {
      return {
        ok: true as const,
        value: Object.freeze({
          ...row.status,
          classification: 'PROVISIONALLY_SETTLED' as const,
          updatedAt: this.now(),
        }),
      };
    }
    return { ok: true as const, value: row.status };
  }

  async retrieveFinalityEvidence(transactionId: string): Promise<OperationResult<FinalityEvidence>> {
    const row = this.transactions.get(transactionId);
    if (!row) {
      return unsupported('retrieveFinalityEvidence');
    }
    const classification =
      row.status.classification === 'ACCEPTED' ? 'SUBMITTED' : row.status.classification;
    return {
      ok: true as const,
      value: Object.freeze({
        transactionId,
        classification,
        evidenceRef: `evidence://${this.rail.providerId}/${transactionId}`,
        observedAt: this.now(),
        ledgerAuthority: false as const,
      }),
    };
  }

  async requestCancellation(transactionId: string): Promise<OperationResult<TransactionStatus>> {
    if (!this.rail.cancellationSupported) {
      return unsupported('requestCancellation');
    }
    const row = this.transactions.get(transactionId);
    if (!row) {
      return unsupported('requestCancellation');
    }
    return {
      ok: true as const,
      value: Object.freeze({
        ...row.status,
        classification: 'REFUNDED' as const,
        updatedAt: this.now(),
      }),
    };
  }

  async requestRefundOrReturn(transactionId: string): Promise<OperationResult<TransactionStatus>> {
    if (!this.rail.refundSupported) {
      return unsupported('requestRefundOrReturn');
    }
    const row = this.transactions.get(transactionId);
    if (!row) {
      return unsupported('requestRefundOrReturn');
    }
    return {
      ok: true as const,
      value: Object.freeze({
        ...row.status,
        classification: 'RETURNED' as const,
        updatedAt: this.now(),
      }),
    };
  }

  async retrieveReconciliationRecords(
    transactionId: string,
  ): Promise<OperationResult<readonly ReconciliationRecord[]>> {
    const row = this.transactions.get(transactionId);
    if (!row?.instruction) {
      return { ok: true as const, value: Object.freeze([]) };
    }
    return {
      ok: true as const,
      value: Object.freeze([
        Object.freeze({
          recordId: `recon_${transactionId}`,
          transactionId,
          amountMinor: row.instruction.amount.minorUnits,
          currency: row.instruction.currency,
          providerReference: row.status.providerReference,
        }),
      ]),
    };
  }

  retrieveProviderHealth() {
    if (this.behavior === 'PROVIDER_OUTAGE') {
      return {
        ok: true as const,
        value: Object.freeze({
          providerId: this.rail.providerId,
          available: false,
          degraded: true,
          checkedAt: this.now(),
        }),
      };
    }
    return {
      ok: true as const,
      value: Object.freeze({
        providerId: this.rail.providerId,
        available: true,
        degraded: false,
        checkedAt: this.now(),
      }),
    };
  }
}