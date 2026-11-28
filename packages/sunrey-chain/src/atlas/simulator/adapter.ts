/**
 * Bank simulator adapter — realistic institutional behavior without live connectivity.
 */

import { sha256Hex } from '../../../../security/src/hash.ts';
import type { InstitutionalBankingAdapter } from '../adapter.ts';
import type { InstitutionCapabilityManifest } from '../types.ts';
import {
  ATLAS_LIVE_CONNECTIVITY_ENABLED,
  type AtlasResult,
  type InstitutionAccountRef,
  type InstitutionAccountState,
  type InstitutionAuthorizedPaymentSubmission,
  type InstitutionBalanceSnapshot,
  type InstitutionFundsReservation,
  type InstitutionFundsReservationRequest,
  type InstitutionHealthAndCapabilityInfo,
  type InstitutionPaymentQuotation,
  type InstitutionPaymentQuotationRequest,
  type InstitutionPaymentStatus,
  type InstitutionReconciliationReport,
  type InstitutionReconciliationRequest,
  type InstitutionSettlementEvidence,
  type InstitutionStatementRecord,
  type InstitutionTenantContext,
  type InstitutionTransactionEvent,
  atlasErr,
  atlasOk,
} from '../types.ts';
import { InstitutionSimulationState } from './state.ts';

function assertTenant(ctx: InstitutionTenantContext, institutionId: string, correlationId: string): AtlasResult<never> | null {
  if (ctx.institutionId !== institutionId) {
    return atlasErr('TENANT_ISOLATION_VIOLATION', 'institution tenant mismatch', correlationId);
  }
  return null;
}

function assertAccountTenant(ref: InstitutionAccountRef, institutionId: string, correlationId: string): AtlasResult<never> | null {
  if (ref.institutionId !== institutionId) {
    return atlasErr('TENANT_ISOLATION_VIOLATION', 'account does not belong to institution', correlationId);
  }
  return null;
}

function capabilityEnabled(
  manifest: InstitutionCapabilityManifest,
  capability: keyof InstitutionCapabilityManifest['capabilities'],
): boolean {
  const row = manifest.capabilities[capability];
  return row.enabled && row.availability === 'AVAILABLE';
}

export class BankSimulatorAdapter implements InstitutionalBankingAdapter {
  readonly adapterId: string;
  readonly institutionId: string;
  readonly #state: InstitutionSimulationState;
  readonly #manifest: InstitutionCapabilityManifest;
  readonly #operationalStatus: 'SIMULATION_ACTIVE' | 'SUSPENDED';

  constructor(input: {
    readonly adapterId: string;
    readonly institutionId: string;
    readonly state: InstitutionSimulationState;
    readonly manifest: InstitutionCapabilityManifest;
    readonly operationalStatus?: 'SIMULATION_ACTIVE' | 'SUSPENDED';
  }) {
    this.adapterId = input.adapterId;
    this.institutionId = input.institutionId;
    this.#state = input.state;
    this.#manifest = input.manifest;
    this.#operationalStatus = input.operationalStatus ?? 'SIMULATION_ACTIVE';
  }

  async getAccountState(ctx: InstitutionTenantContext, ref: InstitutionAccountRef): Promise<AtlasResult<InstitutionAccountState>> {
    const tenant = assertTenant(ctx, this.institutionId, ctx.correlationId) ?? assertAccountTenant(ref, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    if (this.#state.flags.providerOutage) {
      return atlasErr('PROVIDER_UNAVAILABLE', 'simulated provider outage', ctx.correlationId);
    }
    if (!capabilityEnabled(this.#manifest, 'ACCOUNT_INFORMATION')) {
      return atlasErr('OPERATION_UNSUPPORTED', 'account information unsupported', ctx.correlationId);
    }
    const account = this.#state.getAccount(ref);
    if (!account) {
      return atlasErr('VALIDATION_FAILED', 'account not found at institution', ctx.correlationId);
    }
    return atlasOk(
      Object.freeze({
        ref,
        accountName: account.accountName,
        status: account.status,
        restrictions: account.restrictions,
      }),
      ctx.correlationId,
    );
  }

  async getAvailableBalance(ctx: InstitutionTenantContext, ref: InstitutionAccountRef): Promise<AtlasResult<InstitutionBalanceSnapshot>> {
    const tenant = assertTenant(ctx, this.institutionId, ctx.correlationId) ?? assertAccountTenant(ref, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    if (this.#state.flags.providerOutage) {
      return atlasErr('PROVIDER_UNAVAILABLE', 'simulated provider outage', ctx.correlationId);
    }
    if (!capabilityEnabled(this.#manifest, 'BALANCE_INFORMATION')) {
      return atlasErr('OPERATION_UNSUPPORTED', 'balance information unsupported', ctx.correlationId);
    }
    const account = this.#state.getAccount(ref);
    if (!account) {
      return atlasErr('VALIDATION_FAILED', 'account not found at institution', ctx.correlationId);
    }
    const available = account.ledgerBalanceMinorUnits - account.holdsMinorUnits;
    return atlasOk(
      Object.freeze({
        ref,
        ledgerBalanceMinorUnits: account.ledgerBalanceMinorUnits,
        availableBalanceMinorUnits: available,
        holdsMinorUnits: account.holdsMinorUnits,
        asOfUtc: new Date().toISOString(),
      }),
      ctx.correlationId,
    );
  }

  async retrieveTransactionEvents(
    ctx: InstitutionTenantContext,
    ref: InstitutionAccountRef,
    fromUtc: string,
    toUtc: string,
  ): Promise<AtlasResult<readonly InstitutionTransactionEvent[]>> {
    const tenant = assertTenant(ctx, this.institutionId, ctx.correlationId) ?? assertAccountTenant(ref, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    if (!capabilityEnabled(this.#manifest, 'TRANSACTION_HISTORY')) {
      return atlasErr('OPERATION_UNSUPPORTED', 'transaction history unsupported', ctx.correlationId);
    }
    const rows = this.#state
      .orderedEvents()
      .filter((e) => e.ref.accountId === ref.accountId && e.providerTimestampUtc >= fromUtc && e.providerTimestampUtc <= toUtc)
      .map((e): InstitutionTransactionEvent => {
        const event: InstitutionTransactionEvent = {
          eventId: e.eventId,
          ref: e.ref,
          direction: e.direction,
          amountMinorUnits: e.amountMinorUnits,
          bookingStatus: e.bookingStatus,
          narrative: e.narrative,
          providerTimestampUtc: e.providerTimestampUtc,
          ...(e.duplicateOfEventId ? { duplicateOfEventId: e.duplicateOfEventId } : {}),
        };
        return Object.freeze(event);
      });
    return atlasOk(Object.freeze(rows), ctx.correlationId);
  }

  async retrieveStatementRecords(
    ctx: InstitutionTenantContext,
    ref: InstitutionAccountRef,
    fromUtc: string,
    toUtc: string,
  ): Promise<AtlasResult<readonly InstitutionStatementRecord[]>> {
    const tenant = assertTenant(ctx, this.institutionId, ctx.correlationId) ?? assertAccountTenant(ref, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    if (!capabilityEnabled(this.#manifest, 'TRANSACTION_HISTORY')) {
      return atlasErr('OPERATION_UNSUPPORTED', 'statements unsupported', ctx.correlationId);
    }
    const account = this.#state.getAccount(ref);
    if (!account) {
      return atlasErr('VALIDATION_FAILED', 'account not found at institution', ctx.correlationId);
    }
    return atlasOk(
      Object.freeze([
        Object.freeze({
          statementId: sha256Hex(`${ref.accountId}:${fromUtc}:${toUtc}`).slice(0, 20),
          ref,
          periodStartUtc: fromUtc,
          periodEndUtc: toUtc,
          openingBalanceMinorUnits: account.ledgerBalanceMinorUnits,
          closingBalanceMinorUnits: account.ledgerBalanceMinorUnits,
        }),
      ]),
      ctx.correlationId,
    );
  }

  async requestPaymentQuotation(
    ctx: InstitutionTenantContext,
    request: InstitutionPaymentQuotationRequest,
  ): Promise<AtlasResult<InstitutionPaymentQuotation>> {
    const tenant =
      assertTenant(ctx, this.institutionId, ctx.correlationId) ??
      assertAccountTenant(request.ref, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    if (!capabilityEnabled(this.#manifest, 'FX_QUOTATION')) {
      return atlasErr('OPERATION_UNSUPPORTED', 'payment quotation unsupported', ctx.correlationId);
    }
    return atlasOk(
      Object.freeze({
        quotationId: sha256Hex(`quote:${request.beneficiaryReference}`).slice(0, 16),
        expiresAtUtc: new Date(Date.now() + 300_000).toISOString(),
        feeMinorUnits: 25n,
      }),
      ctx.correlationId,
    );
  }

  async requestFundsReservation(
    ctx: InstitutionTenantContext,
    request: InstitutionFundsReservationRequest,
  ): Promise<AtlasResult<InstitutionFundsReservation>> {
    const tenant =
      assertTenant(ctx, this.institutionId, ctx.correlationId) ??
      assertAccountTenant(request.ref, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    if (!capabilityEnabled(this.#manifest, 'FUNDS_RESERVATION')) {
      return atlasErr('OPERATION_UNSUPPORTED', 'funds reservation unsupported', ctx.correlationId);
    }
    const account = this.#state.getAccount(request.ref);
    if (!account) {
      return atlasErr('VALIDATION_FAILED', 'account not found at institution', ctx.correlationId);
    }
    const available = account.ledgerBalanceMinorUnits - account.holdsMinorUnits;
    if (request.amountMinorUnits > available) {
      return atlasOk(Object.freeze({ reservationId: 'rejected', status: 'REJECTED' }), ctx.correlationId);
    }
    const reservationId = sha256Hex(`hold:${request.purpose}`).slice(0, 16);
    this.#state.reservations.set(reservationId, { amountMinorUnits: request.amountMinorUnits, status: 'HELD' });
    const key = this.#state.accountKey(request.ref);
    const next = this.#state.accounts.get(key);
    if (next) {
      this.#state.accounts.set(
        key,
        Object.freeze({
          ...next,
          holdsMinorUnits: next.holdsMinorUnits + request.amountMinorUnits,
        }),
      );
    }
    return atlasOk(Object.freeze({ reservationId, status: 'HELD' }), ctx.correlationId);
  }

  async submitIndependentlyAuthorizedPayment(
    ctx: InstitutionTenantContext,
    submission: InstitutionAuthorizedPaymentSubmission,
  ): Promise<AtlasResult<InstitutionPaymentStatus>> {
    const tenant =
      assertTenant(ctx, this.institutionId, ctx.correlationId) ??
      assertAccountTenant(submission.ref, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    if (!capabilityEnabled(this.#manifest, 'PAYMENT_INITIATION')) {
      return atlasErr('OPERATION_UNSUPPORTED', 'payment initiation unsupported', ctx.correlationId);
    }
    if (this.#state.flags.rejectPayments) {
      return atlasOk(
        Object.freeze({
          paymentId: sha256Hex(`pay-reject:${submission.externalAuthorizationRef}`).slice(0, 16),
          status: 'REJECTED',
          providerStatus: 'REJECTED_BY_INSTITUTION',
        }),
        ctx.correlationId,
      );
    }
    const paymentId = sha256Hex(`pay:${submission.externalAuthorizationRef}:${ctx.idempotencyKey ?? 'none'}`).slice(0, 16);
    const existing = this.#state.payments.get(paymentId);
    if (existing) {
      return atlasOk(
        Object.freeze({
          paymentId: existing.paymentId,
          status: existing.status,
          providerStatus: existing.providerStatus,
        }),
        ctx.correlationId,
      );
    }
    const status: InstitutionPaymentStatus['status'] = this.#state.flags.delayedSettlement ? 'PENDING' : 'ACCEPTED';
    this.#state.payments.set(
      paymentId,
      Object.freeze({
        paymentId,
        institutionId: this.institutionId,
        ref: submission.ref,
        amountMinorUnits: submission.amountMinorUnits,
        status,
        providerStatus: status,
        externalAuthorizationRef: submission.externalAuthorizationRef,
        settleAtUtc: this.#state.flags.delayedSettlement ? null : new Date().toISOString(),
      }),
    );
    return atlasOk(Object.freeze({ paymentId, status, providerStatus: status }), ctx.correlationId);
  }

  async retrieveTransactionStatus(ctx: InstitutionTenantContext, paymentId: string): Promise<AtlasResult<InstitutionPaymentStatus>> {
    const tenant = assertTenant(ctx, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    const payment = this.#state.payments.get(paymentId);
    if (!payment) {
      return atlasOk(Object.freeze({ paymentId, status: 'UNKNOWN', providerStatus: 'NOT_FOUND' }), ctx.correlationId);
    }
    if (payment.ref.institutionId !== this.institutionId) {
      return atlasErr('TENANT_ISOLATION_VIOLATION', 'payment belongs to another institution', ctx.correlationId);
    }
    return atlasOk(
      Object.freeze({ paymentId: payment.paymentId, status: payment.status, providerStatus: payment.providerStatus }),
      ctx.correlationId,
    );
  }

  async retrieveSettlementEvidence(ctx: InstitutionTenantContext, paymentId: string): Promise<AtlasResult<InstitutionSettlementEvidence>> {
    const tenant = assertTenant(ctx, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    if (!capabilityEnabled(this.#manifest, 'SETTLEMENT_CONFIRMATION')) {
      return atlasErr('OPERATION_UNSUPPORTED', 'settlement evidence unsupported', ctx.correlationId);
    }
    const payment = this.#state.payments.get(paymentId);
    if (!payment || payment.ref.institutionId !== this.institutionId) {
      return atlasErr('VALIDATION_FAILED', 'payment not found at institution', ctx.correlationId);
    }
    return atlasOk(
      Object.freeze({
        settlementRef: `settle:${paymentId}`,
        paymentId,
        settledAtUtc: payment.settleAtUtc,
        evidenceDigest: sha256Hex(`${paymentId}:${payment.providerStatus}`),
      }),
      ctx.correlationId,
    );
  }

  async reconcileTransactions(
    ctx: InstitutionTenantContext,
    request: InstitutionReconciliationRequest,
  ): Promise<AtlasResult<InstitutionReconciliationReport>> {
    const tenant = assertTenant(ctx, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    if (!capabilityEnabled(this.#manifest, 'RECONCILIATION')) {
      return atlasErr('OPERATION_UNSUPPORTED', 'reconciliation unsupported', ctx.correlationId);
    }
    if (request.institutionId !== this.institutionId) {
      return atlasErr('TENANT_ISOLATION_VIOLATION', 'reconciliation institution mismatch', ctx.correlationId);
    }
    const inRange = this.#state.events.filter(
      (e) => e.providerTimestampUtc >= request.fromUtc && e.providerTimestampUtc <= request.toUtc && e.ref.currency === request.currency,
    );
    const duplicateEventCount = inRange.filter((e) => e.duplicateOfEventId).length;
    return atlasOk(
      Object.freeze({
        institutionId: this.institutionId,
        matchedCount: inRange.length - duplicateEventCount,
        unmatchedCount: 0,
        duplicateEventCount,
      }),
      ctx.correlationId,
    );
  }

  async retrieveInstitutionHealthAndCapabilityInfo(
    ctx: InstitutionTenantContext,
  ): Promise<AtlasResult<InstitutionHealthAndCapabilityInfo>> {
    const tenant = assertTenant(ctx, this.institutionId, ctx.correlationId);
    if (tenant) return tenant;
    const adapterHealth = this.#state.flags.providerOutage
      ? 'OUTAGE'
      : this.#operationalStatus === 'SUSPENDED'
        ? 'DEGRADED'
        : 'HEALTHY';
    return atlasOk(
      Object.freeze({
        institutionId: this.institutionId,
        operationalStatus: this.#operationalStatus,
        securityQualificationStatus: 'QUALIFIED_SIMULATION',
        adapterHealth,
        manifest: this.#manifest,
        liveConnectivityEnabled: ATLAS_LIVE_CONNECTIVITY_ENABLED,
      }),
      ctx.correlationId,
    );
  }
}