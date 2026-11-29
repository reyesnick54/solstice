import { randomUUID } from 'node:crypto';

import { FrozenClock } from '../../../config/src/clock.ts';
import { asUtcInstant, type UtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import { freezeBeneficiary, type Beneficiary } from '../beneficiary.ts';
import {
  createPrismUniversalRailRuntime,
  executeAuthorizedPayout,
  type PrismUniversalRailRuntime,
} from '../prism-universal-rail/orchestrator.ts';
import { findRail } from '../prism-universal-rail/registry.ts';
import type { FinancialRailInstruction } from '../prism-universal-rail/types.ts';
import { OFF_RAMP_POLICY_VERSION, SIM_OFF_RAMP_NOW } from './constants.ts';
import { verifyNativeAssetAvailability } from './availability.ts';
import { beneficiaryFingerprint, verifyBeneficiaryForPayout } from './beneficiary-controls.ts';
import { buildSaleDisclosure, buildWithdrawalDisclosure } from './disclosures.ts';
import type { OffRampExchangePort } from './exchange-port.ts';
import { buildPayoutSettlementCapsule, sealOffRampReconciliation } from './settlement.ts';
import type {
  FiatWithdrawalIntent,
  NativeAssetSaleIntent,
  NativeOffRampSaleStatus,
  NativeOffRampWithdrawalStatus,
  OffRampPayoutRoute,
  OffRampSaleQuote,
  OffRampSaleRecord,
  OffRampWithdrawalQuote,
  OffRampWithdrawalRecord,
} from './types.ts';

const QUOTE_TTL_MS = 120_000;

export type NativeOffRampPorts = {
  readonly exchange: OffRampExchangePort;
  readonly rail?: PrismUniversalRailRuntime;
};

function id(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, '')}`;
}

function routeToRailId(route: OffRampPayoutRoute): string | null {
  switch (route) {
    case 'DOMESTIC_BANK':
      return 'prism-sim-us-domestic-ach';
    case 'INTERNATIONAL_BANK':
      return 'prism-sim-eu-international';
    case 'REGULATED_REMITTANCE':
      return 'prism-sim-merchant-payout';
    case 'INSTITUTIONAL_PAYMENT_PROVIDER':
      return 'prism-sim-rtp';
    case 'EXTERNAL_STABLECOIN_FIAT_BRIDGE':
      return 'prism-sim-stablecoin-fiat-bridge';
    default:
      return null;
  }
}

export class NativeAssetOffRampRuntime {
  readonly clock: FrozenClock;
  readonly exchange: OffRampExchangePort;
  readonly rail: PrismUniversalRailRuntime;
  readonly sales = new Map<string, OffRampSaleRecord>();
  readonly withdrawals = new Map<string, OffRampWithdrawalRecord>();
  readonly saleQuotes = new Map<string, OffRampSaleQuote>();
  readonly withdrawalQuotes = new Map<string, OffRampWithdrawalQuote>();
  readonly beneficiaries = new Map<string, Beneficiary>();
  readonly saleIdempotency = new Map<string, string>();
  readonly withdrawalIdempotency = new Map<string, string>();

  constructor(input: { readonly now?: UtcInstant; readonly ports: NativeOffRampPorts }) {
    const now = input.now ?? SIM_OFF_RAMP_NOW;
    this.clock = new FrozenClock(now);
    this.exchange = input.ports.exchange;
    this.rail = input.ports.rail ?? createPrismUniversalRailRuntime(() => this.clock.now());
  }

  registerBeneficiary(beneficiary: Beneficiary): Beneficiary {
    const frozen = freezeBeneficiary(beneficiary);
    this.beneficiaries.set(frozen.beneficiaryId, frozen);
    return frozen;
  }

  registerCustomer(input: {
    readonly customerId: string;
    readonly usdAccountId: string;
    readonly sunrey?: bigint;
    readonly moonrey?: bigint;
    readonly usdMinor?: bigint;
  }): void {
    this.exchange.registerCustomer(input);
  }

  createSaleIntent(input: Omit<NativeAssetSaleIntent, 'schema' | 'saleId' | 'quoteReference' | 'authorizationEvidenceRef'>): NativeAssetSaleIntent {
    const existing = this.saleIdempotency.get(input.idempotencyKey);
    if (existing) {
      const record = this.sales.get(existing);
      if (record) {
        return record.intent;
      }
    }
    const saleId = id('sale');
    const intent: NativeAssetSaleIntent = Object.freeze({
      schema: 'sunrey.sff3.prism.native-off-ramp.v1',
      saleId,
      quoteReference: null,
      authorizationEvidenceRef: null,
      ...input,
    });
    const now = this.clock.now();
    this.sales.set(
      saleId,
      Object.freeze({
        intent,
        status: 'CREATED',
        createdAt: now,
        updatedAt: now,
        reservationId: null,
        exchangeOrderId: null,
        executedQuantity: 0n,
        grossProceedsMinor: 0n,
        exchangeFeesMinor: 0n,
        netProceedsMinor: 0n,
        averagePriceUnits: null,
        disclosureRef: null,
        proceedsAccountRef: null,
        reconciliationRef: null,
        exceptionCode: null,
      }),
    );
    this.saleIdempotency.set(input.idempotencyKey, saleId);
    return intent;
  }

  quoteSale(saleId: string): OffRampSaleQuote | { readonly ok: false; readonly reason: string } {
    const record = this.sales.get(saleId);
    if (!record) {
      return { ok: false, reason: 'sale_not_found' };
    }
    this.exchange.ensureLiquidity();
    const decision = verifyNativeAssetAvailability({
      intent: record.intent,
      exchange: this.exchange,
      now: this.clock.now(),
      saleAuthorized: true,
    });
    if (!decision.ok) {
      return { ok: false, reason: decision.reasons[0] ?? 'ineligible' };
    }
    const indicative = this.exchange.indicativePriceUnits(record.intent.nativeAssetId);
    const gross = indicative != null ? (record.intent.nativeQuantity * indicative) / 1_000_000n : null;
    const fees = gross != null ? gross / 100n : 0n;
    const now = this.clock.now();
    const quote: OffRampSaleQuote = Object.freeze({
      quoteId: id('sq'),
      saleId,
      classification: 'INDICATIVE',
      nativeAssetId: record.intent.nativeAssetId,
      nativeQuantity: record.intent.nativeQuantity,
      settlementCurrency: record.intent.settlementCurrency,
      indicativePriceUnits: indicative,
      estimatedGrossMinor: gross,
      estimatedExchangeFeesMinor: fees,
      estimatedNetMinor: gross != null && gross > fees ? gross - fees : null,
      expiresAt: asUtcInstant(new Date(Date.parse(now) + QUOTE_TTL_MS).toISOString()),
      liquidityWarning: 'LIMITED_DEPTH_POSSIBLE',
      noFixedRedemption: true,
    });
    this.saleQuotes.set(quote.quoteId, quote);
    this.sales.set(
      saleId,
      Object.freeze({
        ...record,
        status: 'QUOTED',
        updatedAt: now,
        intent: Object.freeze({ ...record.intent, quoteReference: quote.quoteId }),
      }),
    );
    return quote;
  }

  authorizeSale(saleId: string, authorizationEvidenceRef: string): OffRampSaleRecord | { readonly ok: false; readonly reason: string } {
    const record = this.sales.get(saleId);
    if (!record) {
      return { ok: false, reason: 'sale_not_found' };
    }
    if (this.clock.now() >= record.intent.expiresAt) {
      this.patchSale(saleId, 'EXPIRED', 'intent_expired');
      return { ok: false, reason: 'intent_expired' };
    }
    const eligibility = verifyNativeAssetAvailability({
      intent: record.intent,
      exchange: this.exchange,
      now: this.clock.now(),
      saleAuthorized: true,
    });
    if (!eligibility.ok) {
      this.patchSale(saleId, 'EXCEPTION', eligibility.reasons[0] ?? 'ineligible');
      return { ok: false, reason: eligibility.reasons[0] ?? 'ineligible' };
    }
    const updated = Object.freeze({
      ...record,
      status: 'AUTHORIZED' as const,
      updatedAt: this.clock.now(),
      intent: Object.freeze({ ...record.intent, authorizationEvidenceRef }),
    });
    this.sales.set(saleId, updated);
    return updated;
  }

  reserveAndSubmitSale(saleId: string): OffRampSaleRecord | { readonly ok: false; readonly reason: string } {
    let record = this.sales.get(saleId);
    if (!record || record.status !== 'AUTHORIZED') {
      return { ok: false, reason: 'sale_not_authorized' };
    }
    const reserved = this.exchange.reserveNativeForSale({
      saleId,
      customerId: record.intent.authorizedPrincipal,
      nativeAssetId: record.intent.nativeAssetId,
      quantity: record.intent.nativeQuantity,
    });
    if (!reserved.ok) {
      this.patchSale(saleId, 'EXCEPTION', reserved.reason);
      return { ok: false, reason: reserved.reason };
    }
    record = Object.freeze({
      ...record,
      status: 'ASSET_RESERVED',
      updatedAt: this.clock.now(),
      reservationId: reserved.reservationId,
    });
    this.sales.set(saleId, record);
    const limitPrice =
      record.intent.limitPriceUnits ?? (record.intent.orderKind === 'MARKET' ? 1n : record.intent.limitPriceUnits ?? 10_000n);
    const placed = this.exchange.placeSellOrder({
      customerId: record.intent.authorizedPrincipal,
      nativeAssetId: record.intent.nativeAssetId,
      quantity: record.intent.nativeQuantity,
      priceUnits: limitPrice,
      now: this.clock.now(),
      clientOrderId: record.intent.idempotencyKey,
    });
    if (!placed.ok) {
      this.exchange.releaseNativeReservation(saleId);
      this.patchSale(saleId, 'EXCEPTION', placed.reason);
      return { ok: false, reason: placed.reason };
    }
    const usdAccount = this.exchange.usdAccountId(record.intent.authorizedPrincipal);
    if (!usdAccount) {
      return { ok: false, reason: 'missing_usd_account' };
    }
    return this.syncSaleFromOrder(saleId, placed.orderId, usdAccount);
  }

  cancelSaleUnfilled(saleId: string): OffRampSaleRecord | { readonly ok: false; readonly reason: string } {
    const record = this.sales.get(saleId);
    if (!record?.exchangeOrderId) {
      return { ok: false, reason: 'no_exchange_order' };
    }
    const cancelled = this.exchange.cancelOrder(record.intent.authorizedPrincipal, record.exchangeOrderId);
    if (!cancelled.ok) {
      return { ok: false, reason: cancelled.reason };
    }
    this.exchange.releaseNativeReservation(saleId);
    const updated = Object.freeze({
      ...record,
      status: 'CANCELLED' as const,
      updatedAt: this.clock.now(),
    });
    this.sales.set(saleId, updated);
    return updated;
  }

  private syncSaleFromOrder(saleId: string, orderId: string, usdAccountId: string): OffRampSaleRecord {
    const record = this.sales.get(saleId)!;
    const sync = this.exchange.syncOrder(orderId, usdAccountId);
    const fees = sync.grossProceedsMinor / 100n;
    const net = sync.grossProceedsMinor > fees ? sync.grossProceedsMinor - fees : 0n;
    const avg = sync.executedQuantity > 0n ? (sync.grossProceedsMinor * 1_000_000n) / sync.executedQuantity : null;
    let status: NativeOffRampSaleStatus = 'ORDER_SUBMITTED';
    if (sync.status === 'PARTIALLY_FILLED') {
      status = 'PARTIALLY_FILLED';
    } else if (sync.status === 'FILLED') {
      status = 'FILLED';
    }
    if (net > 0n && (sync.status === 'FILLED' || sync.status === 'PARTIALLY_FILLED')) {
      status = sync.status === 'FILLED' ? 'FIAT_PROCEEDS_AVAILABLE' : 'PARTIALLY_FILLED';
    }
    if (sync.status === 'FILLED' || sync.status === 'PARTIALLY_FILLED') {
      this.exchange.releaseNativeReservation(saleId);
    }
    const disclosure = buildSaleDisclosure(
      Object.freeze({
        ...record,
        executedQuantity: sync.executedQuantity,
        grossProceedsMinor: sync.grossProceedsMinor,
        exchangeFeesMinor: fees,
        netProceedsMinor: net,
        averagePriceUnits: avg,
        status,
      }),
      60,
    );
    const updated = Object.freeze({
      ...record,
      status,
      updatedAt: this.clock.now(),
      exchangeOrderId: orderId,
      executedQuantity: sync.executedQuantity,
      grossProceedsMinor: sync.grossProceedsMinor,
      exchangeFeesMinor: fees,
      netProceedsMinor: net,
      averagePriceUnits: avg,
      disclosureRef: disclosure.disclosureId,
      proceedsAccountRef: usdAccountId,
      reconciliationRef: status === 'FIAT_PROCEEDS_AVAILABLE' ? id('recon_sale') : record.reconciliationRef,
    });
    this.sales.set(saleId, updated);
    return updated;
  }

  availableFiatProceeds(usdAccountId: string): bigint {
    return this.exchange.availableUsd(usdAccountId);
  }

  createWithdrawalIntent(
    input: Omit<
      FiatWithdrawalIntent,
      'schema' | 'withdrawalId' | 'payoutQuoteRef' | 'authorizationReference' | 'saleAuthorizationRef' | 'beneficiaryFingerprint'
    > & { readonly beneficiary: Beneficiary },
  ): FiatWithdrawalIntent {
    const existing = this.withdrawalIdempotency.get(input.idempotencyKey);
    if (existing) {
      const row = this.withdrawals.get(existing);
      if (row) {
        return row.intent;
      }
    }
    const withdrawalId = id('wdr');
    const intent: FiatWithdrawalIntent = Object.freeze({
      schema: 'sunrey.sff3.prism.native-off-ramp.v1',
      withdrawalId,
      payoutQuoteRef: null,
      authorizationReference: null,
      saleAuthorizationRef: null,
      beneficiaryFingerprint: beneficiaryFingerprint(input.beneficiary),
      ...input,
    });
    const now = this.clock.now();
    this.withdrawals.set(
      withdrawalId,
      Object.freeze({
        intent,
        status: 'CREATED',
        createdAt: now,
        updatedAt: now,
        railId: null,
        providerOperationRef: null,
        netPayoutMinor: 0n,
        paymentFeesMinor: 0n,
        fxFeesMinor: 0n,
        capsuleCommitmentId: null,
        atlasCertificateRef: null,
        disclosureRef: null,
        exceptionCode: null,
      }),
    );
    this.withdrawalIdempotency.set(input.idempotencyKey, withdrawalId);
    return intent;
  }

  quoteWithdrawal(withdrawalId: string): OffRampWithdrawalQuote | { readonly ok: false; readonly reason: string } {
    const record = this.withdrawals.get(withdrawalId);
    if (!record) {
      return { ok: false, reason: 'withdrawal_not_found' };
    }
    const available = this.availableFiatProceeds(record.intent.sourceFiatAccountRef);
    if (available < record.intent.availableWithdrawalMinor) {
      return { ok: false, reason: 'unsettled_or_insufficient_fiat' };
    }
    const railId = routeToRailId(record.intent.payoutRoute);
    if (!railId) {
      return { ok: false, reason: 'unsupported_route' };
    }
    const rail = findRail(this.rail.registry, railId);
    if (!rail) {
      return { ok: false, reason: 'rail_not_found' };
    }
    const paymentFees = record.intent.applicableFeesMinor;
    const fxFees = record.intent.currency === 'USD' ? 0n : record.intent.availableWithdrawalMinor / 200n;
    const net = record.intent.availableWithdrawalMinor - paymentFees - fxFees;
    if (net <= 0n) {
      return { ok: false, reason: 'fees_exceed_amount' };
    }
    const quote: OffRampWithdrawalQuote = Object.freeze({
      quoteId: id('wq'),
      withdrawalId,
      currency: record.intent.currency,
      amountMinor: record.intent.availableWithdrawalMinor,
      estimatedNetPayoutMinor: net,
      paymentFeesMinor: paymentFees,
      fxFeesMinor: fxFees,
      payoutRoute: record.intent.payoutRoute,
      railId,
      estimatedSettlementSeconds: rail.expectedSettlementSeconds,
      expiresAt: asUtcInstant(new Date(Date.parse(this.clock.now()) + QUOTE_TTL_MS).toISOString()),
    });
    this.withdrawalQuotes.set(quote.quoteId, quote);
    this.withdrawals.set(
      withdrawalId,
      Object.freeze({
        ...record,
        status: 'QUOTED',
        updatedAt: this.clock.now(),
        intent: Object.freeze({ ...record.intent, payoutQuoteRef: quote.quoteId }),
      }),
    );
    return quote;
  }

  authorizeWithdrawal(
    withdrawalId: string,
    input: { readonly authorizationReference: string; readonly beneficiary: Beneficiary },
  ): OffRampWithdrawalRecord | { readonly ok: false; readonly reason: string } {
    const record = this.withdrawals.get(withdrawalId);
    if (!record || record.status !== 'QUOTED') {
      return { ok: false, reason: 'withdrawal_not_quoted' };
    }
    const beneficiaryCheck = verifyBeneficiaryForPayout({
      beneficiary: input.beneficiary,
      expectedOwnerId: record.intent.authorizedPrincipal,
      expectedBeneficiaryId: record.intent.verifiedBeneficiaryId,
      fingerprintAtAuthorization: record.intent.beneficiaryFingerprint,
    });
    if (!beneficiaryCheck.ok) {
      this.patchWithdrawal(withdrawalId, 'EXCEPTION', beneficiaryCheck.reason ?? 'beneficiary_failed');
      return { ok: false, reason: beneficiaryCheck.reason ?? 'beneficiary_failed' };
    }
    const quote = record.intent.payoutQuoteRef ? this.withdrawalQuotes.get(record.intent.payoutQuoteRef) : null;
    const capsule = buildPayoutSettlementCapsule({
      withdrawalId,
      payoutMinor: quote?.estimatedNetPayoutMinor ?? record.intent.availableWithdrawalMinor,
      currency: record.intent.currency,
      beneficiaryFingerprint: record.intent.beneficiaryFingerprint,
      now: this.clock.now(),
    });
    const updated = Object.freeze({
      ...record,
      status: 'AUTHORIZED' as const,
      updatedAt: this.clock.now(),
      capsuleCommitmentId: capsule.commitmentId,
      intent: Object.freeze({ ...record.intent, authorizationReference: input.authorizationReference }),
    });
    this.withdrawals.set(withdrawalId, updated);
    return updated;
  }

  async submitWithdrawal(withdrawalId: string): Promise<OffRampWithdrawalRecord | { readonly ok: false; readonly reason: string }> {
    const record = this.withdrawals.get(withdrawalId);
    if (!record || record.status !== 'AUTHORIZED') {
      return { ok: false, reason: 'withdrawal_not_authorized' };
    }
    const quote = record.intent.payoutQuoteRef ? this.withdrawalQuotes.get(record.intent.payoutQuoteRef) : null;
    if (!quote) {
      return { ok: false, reason: 'missing_quote' };
    }
    const reserve = this.exchange.reserveUsd(record.intent.sourceFiatAccountRef, quote.amountMinor);
    if (!reserve.ok) {
      this.patchWithdrawal(withdrawalId, 'EXCEPTION', reserve.code);
      return { ok: false, reason: reserve.code };
    }
    const instruction: FinancialRailInstruction = Object.freeze({
      transactionId: withdrawalId,
      authorizedPrincipal: record.intent.authorizedPrincipal,
      sourceFinancialAccount: record.intent.sourceFiatAccountRef,
      destinationReference: record.intent.destinationAccountRef,
      amount: Money.fromMinorUnits(quote.estimatedNetPayoutMinor, quote.currency),
      currency: quote.currency,
      quoteReference: quote.quoteId,
      reservationReference: reserve.holdId,
      complianceEvidenceRefs: record.intent.complianceEvidenceRefs,
      executionAuthorityId: record.intent.authorizationReference ?? 'sim_ea_offramp',
      policyRef: OFF_RAMP_POLICY_VERSION,
      idempotencyKey: record.intent.idempotencyKey,
      correlationId: withdrawalId,
    });
    const payout = await executeAuthorizedPayout(this.rail, quote.railId, instruction);
    if (!payout.ok) {
      this.exchange.releaseUsd(reserve.holdId);
      this.patchWithdrawal(withdrawalId, 'EXCEPTION', payout.reason);
      return { ok: false, reason: payout.reason };
    }
    if (!payout.result.ok) {
      this.exchange.releaseUsd(reserve.holdId);
      this.patchWithdrawal(withdrawalId, 'EXCEPTION', payout.result.code);
      return { ok: false, reason: payout.result.code };
    }
    const classification = payout.result.value.classification;
    let status: NativeOffRampWithdrawalStatus = 'SUBMITTED';
    if (classification === 'FINALIZED') {
      status = 'FINALIZED';
    } else if (classification === 'REJECTED') {
      status = 'REJECTED';
      this.exchange.releaseUsd(reserve.holdId);
    } else if (classification === 'UNKNOWN' || classification === 'UNAVAILABLE') {
      status = 'EXCEPTION';
    } else {
      status = 'PENDING';
    }
    const disclosure = buildWithdrawalDisclosure(
      Object.freeze({
        ...record,
        netPayoutMinor: quote.estimatedNetPayoutMinor,
        paymentFeesMinor: quote.paymentFeesMinor,
        fxFeesMinor: quote.fxFeesMinor,
        status,
      }),
      quote.estimatedSettlementSeconds,
    );
    const recon =
      status === 'FINALIZED'
        ? sealOffRampReconciliation({
            withdrawalId,
            providerOperationRef: payout.result.value.providerReference,
            finalized: true,
            now: this.clock.now(),
          })
        : null;
    const updated = Object.freeze({
      ...record,
      status,
      updatedAt: this.clock.now(),
      railId: quote.railId,
      providerOperationRef: payout.result.value.providerReference,
      netPayoutMinor: quote.estimatedNetPayoutMinor,
      paymentFeesMinor: quote.paymentFeesMinor,
      fxFeesMinor: quote.fxFeesMinor,
      disclosureRef: disclosure.disclosureId,
      atlasCertificateRef: recon?.reconciliationId ?? null,
    });
    this.withdrawals.set(withdrawalId, updated);
    return updated;
  }

  private patchSale(saleId: string, status: NativeOffRampSaleStatus, exceptionCode: string): void {
    const record = this.sales.get(saleId);
    if (!record) {
      return;
    }
    this.sales.set(saleId, Object.freeze({ ...record, status, exceptionCode, updatedAt: this.clock.now() }));
  }

  private patchWithdrawal(withdrawalId: string, status: NativeOffRampWithdrawalStatus, exceptionCode: string): void {
    const record = this.withdrawals.get(withdrawalId);
    if (!record) {
      return;
    }
    this.withdrawals.set(withdrawalId, Object.freeze({ ...record, status, exceptionCode, updatedAt: this.clock.now() }));
  }
}

export function createNativeAssetOffRampRuntime(input: {
  readonly now?: UtcInstant;
  readonly ports: NativeOffRampPorts;
}): NativeAssetOffRampRuntime {
  return new NativeAssetOffRampRuntime(input);
}