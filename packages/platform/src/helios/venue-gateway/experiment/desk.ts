import { createHash } from 'node:crypto';
import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type Clock,
  type LiveCapabilityEnv,
} from '@solstice/config';
import { asCustomerId, type CustomerId, type UtcInstant } from '@solstice/domain';
import { asEconomicWorkOrderId, type EconomicWorkOrderId } from '../../ids.ts';
import { HeliosOrderLifecycleService } from '../../order-lifecycle/service.ts';
import { isTerminalHeliosOrderStatus } from '../../order-lifecycle/taxonomy.ts';
import type { HeliosOrder, HeliosOrderFailure } from '../../order-lifecycle/types.ts';
import { decimalToUnits, mulDivHalfUp } from '../decimal.ts';
import { heliosVenueDeskBinding, type HeliosVenueDeskBinding } from './venue-binding.ts';
import { OutboxHeliosProviderPort, VenueOrderPump, type PumpReport } from '../outbox.ts';
import type { HeliosVenueOrderGateway, VenueQuote } from '../types.ts';
import { ExperimentBook, type BookPosition } from './book.ts';
import {
  DEFAULT_EXPERIMENT_LIMITS,
  evaluateExperimentOrder,
  type ExperimentDecision,
  type ExperimentMode,
  type ExperimentRiskLimits,
} from './policy.ts';

export type ExperimentKernelPort = (input: {
  readonly customerId: CustomerId;
  readonly workOrderId: EconomicWorkOrderId;
  readonly proposalId: string;
}) => { readonly permitted: boolean; readonly authorityReference: string | null };

export type ExperimentProposal = {
  readonly proposalId: string;
  readonly instrumentId: string;
  readonly side: 'BUY' | 'SELL';
  readonly quantityUnits: string;
  readonly orderType: 'MARKET' | 'LIMIT';
  readonly limitPriceMinorUnits?: string;
  /** Why HELIOS wants this trade, in words. Shown to approvers and logged. */
  readonly rationale: string;
};

export type ProposalResult = {
  readonly decision: ExperimentDecision;
  readonly orderId: string | null;
  readonly status: HeliosOrder['status'] | null;
  readonly refusal: HeliosOrderFailure | null;
};

export type DeskEvent = {
  readonly seq: number;
  readonly at: UtcInstant;
  readonly kind: string;
  readonly actor: string;
  readonly detail: Readonly<Record<string, string>>;
  readonly prevHash: string;
  readonly hash: string;
};

export type DeskSnapshot = {
  readonly experimentId: string;
  readonly venueId: string;
  readonly asOf: UtcInstant;
  readonly environment: 'SIMULATION' | 'LIVE';
  readonly mode: ExperimentMode;
  readonly killSwitchEngaged: boolean;
  readonly startingCashMinorUnits: string;
  readonly cashMinorUnits: string;
  readonly equityMinorUnits: string | null;
  readonly netResultMinorUnits: string | null;
  readonly feesMinorUnits: string;
  readonly realizedMinorUnits: string;
  readonly dayStartEquityMinorUnits: string;
  readonly benchmark: { readonly instrumentId: string; readonly buyAndHoldValueMinorUnits: string | null };
  readonly positions: readonly BookPosition[];
  readonly openOrders: readonly {
    readonly orderId: string;
    readonly instrumentId: string;
    readonly side: string;
    readonly quantityUnits: string;
    readonly status: string;
    readonly providerOrderId: string | null;
  }[];
  readonly pendingApprovals: readonly (ExperimentProposal & { readonly orderId: string })[];
  readonly unresolvedSubmits: PumpReport['unresolved'];
  readonly venueCashDriftMinorUnits: string | null;
  readonly recentEvents: readonly DeskEvent[];
};

const OPEN_AT_VENUE = new Set<HeliosOrder['status']>([
  'SUBMITTED',
  'ACKNOWLEDGED',
  'PARTIALLY_FILLED',
  'CANCEL_PENDING',
  'UNKNOWN',
  'RECONCILIATION_REQUIRED',
]);

/**
 * Runs the HELIOS live experiment against one venue account.
 *
 * HELIOS proposes; this desk applies the deterministic experiment policy, asks
 * the Kernel port, and only then lets the order lifecycle queue the order. The
 * pump talks to the venue; the lifecycle reconciles from venue answers; the
 * book is built only from venue fills. Every decision is hash-chained.
 */
export class HeliosExperimentDesk {
  readonly experimentId: string;
  readonly environment: 'SIMULATION' | 'LIVE';
  readonly limits: ExperimentRiskLimits;
  readonly service: HeliosOrderLifecycleService;
  readonly port: OutboxHeliosProviderPort;
  private readonly pump: VenueOrderPump;
  private readonly gateway: HeliosVenueOrderGateway;
  private readonly clock: Clock;
  private readonly customerId: CustomerId;
  private readonly providerAccountId: string;
  private readonly workOrderId: EconomicWorkOrderId;
  private readonly book: ExperimentBook;
  private readonly binding: HeliosVenueDeskBinding;
  private readonly lotDecimals: (instrumentId: string) => number;
  private readonly orderMinUnits: (instrumentId: string) => bigint | null;
  private readonly benchmarkInstrumentId: string;
  private readonly cashBalanceAssets: readonly string[];

  private mode: ExperimentMode;
  private killSwitch = false;
  private readonly quotes = new Map<string, VenueQuote>();
  private readonly benchmarkStart = new Map<string, bigint>();
  private readonly reservations = new Map<string, { orderId: string; side: 'BUY' | 'SELL'; amount: bigint }>();
  private readonly pending = new Map<string, ExperimentProposal>();
  private readonly submissionTimes: UtcInstant[] = [];
  private readonly events: DeskEvent[] = [];
  private dayStart: { date: string; equity: bigint };
  private submitting: { orderId: string } | null = null;
  private lastReport: PumpReport | null = null;
  private venueCashDrift: bigint | null = null;

  constructor(input: {
    readonly experimentId: string;
    readonly gateway: HeliosVenueOrderGateway;
    readonly clock: Clock;
    readonly kernelPermits: ExperimentKernelPort;
    readonly startingCashMinorUnits: bigint;
    readonly limits?: ExperimentRiskLimits;
    readonly mode?: ExperimentMode;
    readonly absentGraceMs?: number;
    /** Kraken or Alpaca defaults; override lot/order helpers when needed. */
    readonly venueBinding?: HeliosVenueDeskBinding;
    readonly lotDecimals?: (instrumentId: string) => number;
    readonly orderMinUnits?: (instrumentId: string) => bigint | null;
    /**
     * LIVE sends real orders. It requires the gateway to use a live transport
     * and `liveCapability` to be active (ADR-0048). Default SIMULATION.
     */
    readonly environment?: 'SIMULATION' | 'LIVE';
    readonly liveCapability?: string;
    readonly liveEnv?: LiveCapabilityEnv;
    readonly liveCapabilityActivationStore?: CapabilityActivationStore;
  }) {
    this.experimentId = input.experimentId;
    this.environment = input.environment ?? 'SIMULATION';
    if (this.environment === 'LIVE') {
      if (!input.liveCapability) throw new Error('a LIVE desk needs a liveCapability');
      assertLiveCapabilityActive(input.liveCapability, input.liveEnv ?? process.env, {
        activationStore: input.liveCapabilityActivationStore,
      });
    }
    this.binding = input.venueBinding ?? heliosVenueDeskBinding(input.gateway);
    this.gateway = this.binding.gateway;
    this.clock = input.clock;
    this.limits = input.limits ?? DEFAULT_EXPERIMENT_LIMITS;
    this.mode = input.mode ?? 'SHADOW';
    this.lotDecimals = input.lotDecimals ?? this.binding.lotDecimals;
    this.orderMinUnits = input.orderMinUnits ?? this.binding.orderMinUnits;
    this.benchmarkInstrumentId = this.binding.benchmarkInstrumentId;
    this.cashBalanceAssets = this.binding.cashBalanceAssets;
    this.customerId = asCustomerId(`helios_experiment_${input.experimentId}`);
    this.providerAccountId = `${input.gateway.venueId}:${input.experimentId}`;
    this.workOrderId = asEconomicWorkOrderId(`ewo_helios_experiment_${input.experimentId}`);
    this.book = new ExperimentBook({ startingCashMinorUnits: input.startingCashMinorUnits, lotDecimals: this.lotDecimals });
    this.dayStart = { date: this.clock.now().slice(0, 10), equity: input.startingCashMinorUnits };

    this.port = new OutboxHeliosProviderPort(input.gateway.venueId, this.environment);
    const pumpInput = { port: this.port, gateway: input.gateway, clock: input.clock };
    this.pump = new VenueOrderPump(
      input.absentGraceMs === undefined ? pumpInput : { ...pumpInput, absentGraceMs: input.absentGraceMs },
    );
    this.service = new HeliosOrderLifecycleService({
      clock: input.clock,
      provider: this.port,
      ...(input.liveCapability ? { liveCapability: input.liveCapability } : {}),
      ...(input.liveEnv ? { liveEnv: input.liveEnv } : {}),
      ...(input.liveCapabilityActivationStore
        ? { liveCapabilityActivationStore: input.liveCapabilityActivationStore }
        : {}),
      validation: {
        // Decision-Validity Envelopes do not apply here; the experiment policy
        // and the Kernel port below are the gates.
        envelopeValid: () => true,
        mandateActive: () => !this.killSwitch && this.mode !== 'SHADOW',
        accountOwned: (customerId, accountId) => customerId === this.customerId && accountId === this.providerAccountId,
        capitalAvailable: () => true, // decided by the capital reservation below
        providerCapable: (route, instrumentId) =>
          route === input.gateway.venueId && this.limits.allowedInstruments.includes(instrumentId),
        marketOpen: (instrumentId) => this.quoteAgeMs(instrumentId) !== null,
        riskPermits: () => this.recheckSubmitting(),
        kernelPermits: input.kernelPermits,
      },
      capital: {
        reserve: ({ orderId, amountMinorUnits }) => {
          const order = this.service.store.getOrder(orderId);
          if (!order) return { ok: false, message: 'unknown order' };
          const amount = BigInt(amountMinorUnits);
          if (order.side === 'BUY') {
            const need = amount + (amount * BigInt(this.limits.feeReserveBps)) / 10_000n;
            if (need > this.availableCash(orderId)) return { ok: false, message: 'insufficient experiment cash' };
          }
          const reservationId = `res_${orderId}`;
          this.reservations.set(reservationId, { orderId, side: order.side, amount });
          return { ok: true, reservationId };
        },
        release: ({ reservationId }) => {
          this.reservations.delete(reservationId);
        },
      },
    });
    this.log('DESK_STARTED', 'system', {
      venue: input.gateway.venueId,
      environment: this.environment,
      mode: this.mode,
      startingCashMinorUnits: input.startingCashMinorUnits.toString(),
    });
  }

  // ---------- controls ----------

  setMode(mode: ExperimentMode, actor: string): { readonly ok: boolean; readonly reason?: string } {
    if (this.killSwitch && mode !== 'SHADOW') {
      this.log('MODE_CHANGE_REFUSED', actor, { requested: mode, reason: 'kill switch engaged' });
      return { ok: false, reason: 'kill switch engaged' };
    }
    this.log('MODE_CHANGED', actor, { from: this.mode, to: mode });
    this.mode = mode;
    return { ok: true };
  }

  async engageKillSwitch(actor: string, reason: string): Promise<PumpReport> {
    this.killSwitch = true;
    this.log('KILL_SWITCH_ENGAGED', actor, { reason });
    for (const [orderId] of this.pending) this.log('APPROVAL_VOIDED', 'system', { orderId, reason: 'kill switch' });
    this.pending.clear();
    for (const order of this.service.store.forCustomer(this.customerId)) {
      this.cancelOne(order, actor);
    }
    return this.sync();
  }

  releaseKillSwitch(actor: string, reason: string): void {
    this.killSwitch = false;
    this.mode = 'SHADOW';
    this.log('KILL_SWITCH_RELEASED', actor, { reason, mode: 'SHADOW' });
  }

  async cancelOrder(orderId: string, actor: string): Promise<PumpReport> {
    const order = this.service.store.getOrder(orderId as HeliosOrder['orderId']);
    if (order) this.cancelOne(order, actor);
    return this.sync();
  }

  // ---------- proposals ----------

  async propose(proposal: ExperimentProposal, actor = 'helios'): Promise<ProposalResult> {
    const decision = this.evaluate(proposal, false, null);
    this.log('PROPOSAL_DECIDED', actor, {
      proposalId: proposal.proposalId,
      instrumentId: proposal.instrumentId,
      side: proposal.side,
      quantityUnits: proposal.quantityUnits,
      outcome: decision.outcome,
      reasons: decision.reasons.join(','),
      rationale: proposal.rationale,
    });
    if (decision.outcome === 'BLOCK' || decision.outcome === 'SHADOW_ONLY') {
      return { decision, orderId: null, status: null, refusal: null };
    }

    const created = this.service.createOrder({
      customerId: this.customerId,
      providerAccountId: this.providerAccountId,
      workOrderId: this.workOrderId,
      strategyCapsuleRef: null,
      proposalId: proposal.proposalId,
      envelopeId: null,
      instrumentId: proposal.instrumentId,
      side: proposal.side,
      quantityUnits: proposal.quantityUnits,
      notionalMinorUnits: this.estimateNotional(proposal).toString(),
      orderType: proposal.orderType,
      limitPriceMinorUnits: proposal.limitPriceMinorUnits ?? null,
      timeInForce: proposal.orderType === 'LIMIT' ? 'GTC' : 'IOC',
      currency: 'USD',
      providerRoute: this.gateway.venueId,
      environment: this.environment,
      idempotencyKey: proposal.proposalId,
      now: this.clock.now(),
    });
    if (!created.ok) {
      this.log('ORDER_REFUSED', 'system', { proposalId: proposal.proposalId, code: created.error.code, message: created.error.message });
      return { decision, orderId: null, status: null, refusal: created.error };
    }
    const order = created.value;
    if (order.status !== 'PROPOSED') {
      // Same proposal id seen before: never dispatch twice.
      return { decision, orderId: order.orderId, status: order.status, refusal: null };
    }
    if (decision.outcome === 'NEEDS_APPROVAL') {
      this.pending.set(order.orderId, proposal);
      this.log('APPROVAL_REQUESTED', 'system', { orderId: order.orderId, proposalId: proposal.proposalId });
      return { decision, orderId: order.orderId, status: order.status, refusal: null };
    }
    return this.dispatch(order.orderId, decision);
  }

  async approve(orderId: string, approver: string): Promise<ProposalResult> {
    const proposal = this.pending.get(orderId);
    if (!proposal) {
      const notFound: ExperimentDecision = { outcome: 'BLOCK', reasons: ['NO_PENDING_APPROVAL'] };
      return { decision: notFound, orderId, status: null, refusal: null };
    }
    this.pending.delete(orderId);
    const decision = this.evaluate(proposal, true, orderId);
    this.log('APPROVAL_GIVEN', approver, { orderId, outcome: decision.outcome, reasons: decision.reasons.join(',') });
    if (decision.outcome !== 'ALLOW') {
      return { decision, orderId, status: 'PROPOSED', refusal: null };
    }
    return this.dispatch(orderId, decision);
  }

  rejectProposal(orderId: string, approver: string, reason: string): boolean {
    const had = this.pending.delete(orderId);
    if (had) this.log('APPROVAL_REJECTED', approver, { orderId, reason });
    return had;
  }

  // ---------- venue sync ----------

  async refreshQuotes(): Promise<void> {
    for (const instrumentId of this.limits.allowedInstruments) {
      const quote = await this.gateway.quote(instrumentId);
      if ('error' in quote) {
        this.log('QUOTE_UNAVAILABLE', 'system', { instrumentId, error: quote.error });
        continue;
      }
      this.quotes.set(instrumentId, quote);
      if (!this.benchmarkStart.has(instrumentId)) this.benchmarkStart.set(instrumentId, quote.lastMinorUnits);
    }
  }

  /** Talks to the venue, reconciles every open order, applies new fills, checks the venue's cash. */
  async sync(): Promise<PumpReport> {
    const report = await this.pump.drain();
    this.lastReport = report;
    for (const problem of report.problems) this.log('VENUE_PROBLEM', 'system', { detail: problem });

    for (const order of this.service.store.forCustomer(this.customerId)) {
      if (order.status === 'PROPOSED' || isTerminalHeliosOrderStatus(order.status)) continue;
      if (!this.port.query(order.externalOperationId).found) continue;
      const before = order.status;
      const result = this.service.reconcileOrder(order.orderId, this.customerId);
      if (result.ok && result.value.status !== before) {
        this.log('ORDER_STATUS', 'system', { orderId: order.orderId, from: before, to: result.value.status });
      }
    }

    for (const order of this.service.store.forCustomer(this.customerId)) {
      for (const fill of this.service.store.getFills(order.orderId)) {
        const applied = this.book.apply({
          fillId: fill.fillId,
          instrumentId: fill.instrumentId,
          side: order.side,
          quantityUnits: fill.quantityUnits,
          notionalMinorUnits: fill.notionalMinorUnits,
          feeMinorUnits: fill.feeMinorUnits,
        });
        if (applied) {
          this.log('FILL_APPLIED', 'system', {
            orderId: order.orderId,
            providerFillId: fill.providerFillId,
            side: order.side,
            quantityUnits: fill.quantityUnits,
            priceMinorUnits: fill.priceMinorUnits,
            feeMinorUnits: fill.feeMinorUnits,
          });
        }
      }
    }

    await this.refreshQuotes();
    this.rollDay();
    await this.checkVenueCash();
    return report;
  }

  snapshot(): DeskSnapshot {
    const equity = this.equity();
    const benchStart = this.benchmarkStart.get(this.benchmarkInstrumentId);
    const benchNow = this.quotes.get(this.benchmarkInstrumentId)?.lastMinorUnits;
    const benchmark =
      benchStart !== undefined && benchNow !== undefined && benchStart > 0n
        ? ((this.book.startingCashMinorUnits() * benchNow) / benchStart).toString()
        : null;
    return {
      experimentId: this.experimentId,
      venueId: this.gateway.venueId,
      asOf: this.clock.now(),
      environment: this.environment,
      mode: this.mode,
      killSwitchEngaged: this.killSwitch,
      startingCashMinorUnits: this.book.startingCashMinorUnits().toString(),
      cashMinorUnits: this.book.cashMinorUnits().toString(),
      equityMinorUnits: equity === null ? null : equity.toString(),
      netResultMinorUnits: equity === null ? null : (equity - this.book.startingCashMinorUnits()).toString(),
      feesMinorUnits: this.book.feesMinorUnits().toString(),
      realizedMinorUnits: this.book.realizedMinorUnits().toString(),
      dayStartEquityMinorUnits: this.dayStart.equity.toString(),
      benchmark: { instrumentId: this.benchmarkInstrumentId, buyAndHoldValueMinorUnits: benchmark },
      positions: this.book.positionsView(this.marks()),
      openOrders: this.openOrders().map((o) => ({
        orderId: o.orderId,
        instrumentId: o.instrumentId,
        side: o.side,
        quantityUnits: o.quantityUnits,
        status: o.status,
        providerOrderId: o.providerOrderId,
      })),
      pendingApprovals: [...this.pending.entries()].map(([orderId, p]) => ({ ...p, orderId })),
      unresolvedSubmits: this.lastReport?.unresolved ?? [],
      venueCashDriftMinorUnits: this.venueCashDrift === null ? null : this.venueCashDrift.toString(),
      recentEvents: this.events.slice(-50),
    };
  }

  eventLog(): readonly DeskEvent[] {
    return this.events;
  }

  /** Recomputes the hash chain; false means the log was altered. */
  verifyEventLog(): boolean {
    let prev = 'genesis';
    for (const event of this.events) {
      if (event.prevHash !== prev || event.hash !== this.hashEvent(event)) return false;
      prev = event.hash;
    }
    return true;
  }

  // ---------- internals ----------

  private async dispatch(orderId: string, decision: ExperimentDecision): Promise<ProposalResult> {
    this.submitting = { orderId };
    const submitted = this.service.submitOrder(orderId as HeliosOrder['orderId'], this.customerId);
    this.submitting = null;
    if (!submitted.ok) {
      this.log('ORDER_REFUSED', 'system', { orderId, code: submitted.error.code, message: submitted.error.message });
      const current = this.service.store.getOrder(orderId as HeliosOrder['orderId']);
      return { decision, orderId, status: current?.status ?? null, refusal: submitted.error };
    }
    this.submissionTimes.push(this.clock.now());
    this.log('ORDER_QUEUED', 'system', { orderId, externalOperationId: submitted.value.externalOperationId });
    await this.sync();
    const current = this.service.store.getOrder(orderId as HeliosOrder['orderId']);
    return { decision, orderId, status: current?.status ?? null, refusal: null };
  }

  private cancelOne(order: HeliosOrder, actor: string): void {
    if (order.status === 'ACKNOWLEDGED' || order.status === 'PARTIALLY_FILLED') {
      const result = this.service.requestCancellation(order.orderId, this.customerId);
      this.log('CANCEL_REQUESTED', actor, { orderId: order.orderId, ok: String(result.ok) });
    } else if (order.status === 'SUBMITTED' || order.status === 'UNKNOWN') {
      // Queued or ambiguous: withdraw from the outbox, or ask the venue to cancel.
      const result = this.port.cancel(order.providerOrderId ?? '', order.externalOperationId);
      this.log('CANCEL_REQUESTED', actor, { orderId: order.orderId, outcome: result.outcome });
    } else if (order.status === 'PROPOSED' && this.pending.delete(order.orderId)) {
      this.log('APPROVAL_VOIDED', actor, { orderId: order.orderId });
    }
  }

  /** Called by the lifecycle's riskPermits hook at both pre-reserve and pre-broker. */
  private recheckSubmitting(): boolean {
    if (!this.submitting) return false; // nothing reaches the venue except through dispatch()
    const order = this.service.store.getOrder(this.submitting.orderId as HeliosOrder['orderId']);
    if (!order) return false;
    const decision = this.evaluate(
      {
        proposalId: order.proposalId,
        instrumentId: order.instrumentId,
        side: order.side,
        quantityUnits: order.quantityUnits,
        orderType: order.orderType,
        ...(order.limitPriceMinorUnits === null ? {} : { limitPriceMinorUnits: order.limitPriceMinorUnits }),
        rationale: '',
      },
      true,
      order.orderId,
    );
    return decision.outcome === 'ALLOW';
  }

  private evaluate(proposal: ExperimentProposal, approved: boolean, selfOrderId: string | null): ExperimentDecision {
    const equity = this.equity() ?? this.book.cashMinorUnits();
    const open = this.openOrders().filter((o) => o.orderId !== selfOrderId);
    const otherPositions = new Set(this.book.instrumentsHeld().filter((id) => id !== proposal.instrumentId));
    for (const o of open) if (o.side === 'BUY' && o.instrumentId !== proposal.instrumentId) otherPositions.add(o.instrumentId);
    const committedSell = open
      .filter((o) => o.side === 'SELL' && o.instrumentId === proposal.instrumentId)
      .reduce((sum, o) => sum + BigInt(o.quantityUnits), 0n);
    const hourAgo = Date.parse(this.clock.now()) - 3_600_000;
    let quantity = 0n;
    try {
      quantity = BigInt(proposal.quantityUnits);
    } catch {
      quantity = 0n;
    }
    return evaluateExperimentOrder(this.limits, {
      mode: this.mode,
      killSwitchEngaged: this.killSwitch,
      instrumentId: proposal.instrumentId,
      side: proposal.side,
      quantityUnits: quantity,
      orderMinUnits: this.orderMinUnits(proposal.instrumentId),
      notionalMinorUnits: this.estimateNotional(proposal),
      equityMinorUnits: equity,
      startEquityMinorUnits: this.book.startingCashMinorUnits(),
      dayStartEquityMinorUnits: this.dayStart.equity,
      availableCashMinorUnits: this.availableCash(selfOrderId),
      heldUnits: this.book.held(proposal.instrumentId),
      committedSellUnits: committedSell,
      otherOpenPositions: otherPositions.size,
      ordersInLastHour: this.submissionTimes.filter((t) => Date.parse(t) > hourAgo).length,
      quoteAgeMs: this.quoteAgeMs(proposal.instrumentId),
      approved,
    });
  }

  private estimateNotional(proposal: ExperimentProposal): bigint {
    let quantity: bigint;
    try {
      quantity = BigInt(proposal.quantityUnits);
    } catch {
      return 0n;
    }
    const quote = this.quotes.get(proposal.instrumentId);
    let price: bigint | null = null;
    if (proposal.orderType === 'LIMIT' && proposal.limitPriceMinorUnits) price = BigInt(proposal.limitPriceMinorUnits);
    else if (quote) price = proposal.side === 'BUY' ? quote.askMinorUnits : quote.bidMinorUnits;
    if (price === null) return 0n;
    return mulDivHalfUp(quantity, price, this.lotDecimals(proposal.instrumentId));
  }

  private availableCash(excludeOrderId: string | null): bigint {
    let reserved = 0n;
    for (const r of this.reservations.values()) {
      if (r.side !== 'BUY' || r.orderId === excludeOrderId) continue;
      reserved += r.amount + (r.amount * BigInt(this.limits.feeReserveBps)) / 10_000n;
    }
    return this.book.cashMinorUnits() - reserved;
  }

  private openOrders(): HeliosOrder[] {
    return this.service.store.forCustomer(this.customerId).filter((o) => OPEN_AT_VENUE.has(o.status));
  }

  private quoteAgeMs(instrumentId: string): number | null {
    const quote = this.quotes.get(instrumentId);
    if (!quote) return null;
    return Date.parse(this.clock.now()) - Date.parse(quote.observedAt);
  }

  /** Marks at the bid: what holdings would fetch if sold now. */
  private marks(): Map<string, bigint> {
    const marks = new Map<string, bigint>();
    for (const [id, q] of this.quotes) marks.set(id, q.bidMinorUnits);
    return marks;
  }

  private equity(): bigint | null {
    return this.book.equity(this.marks());
  }

  private rollDay(): void {
    const date = this.clock.now().slice(0, 10);
    if (date !== this.dayStart.date) {
      const equity = this.equity() ?? this.dayStart.equity;
      this.dayStart = { date, equity };
      this.log('DAY_ROLLED', 'system', { date, dayStartEquityMinorUnits: equity.toString() });
    }
  }

  private async checkVenueCash(): Promise<void> {
    const balances = await this.gateway.balances();
    if ('error' in balances) {
      this.log('BALANCE_UNAVAILABLE', 'system', { error: balances.error });
      return;
    }
    const usd = balances.find((b) => this.cashBalanceAssets.includes(b.asset));
    if (!usd) return;
    const venueCash = decimalToUnits(usd.amount, 2, 'DOWN');
    const drift = venueCash - this.book.cashMinorUnits();
    if (this.venueCashDrift !== drift) {
      this.log('VENUE_CASH_CHECKED', 'system', { venueCashMinorUnits: venueCash.toString(), driftMinorUnits: drift.toString() });
    }
    this.venueCashDrift = drift;
  }

  private hashEvent(event: Omit<DeskEvent, 'hash'> | DeskEvent): string {
    const { seq, at, kind, actor, detail, prevHash } = event;
    return createHash('sha256').update(JSON.stringify({ seq, at, kind, actor, detail, prevHash })).digest('hex');
  }

  private log(kind: string, actor: string, detail: Record<string, string>): void {
    const prevHash = this.events.at(-1)?.hash ?? 'genesis';
    const base = { seq: this.events.length + 1, at: this.clock.now(), kind, actor, detail: Object.freeze({ ...detail }), prevHash };
    this.events.push(Object.freeze({ ...base, hash: this.hashEvent(base) }));
  }
}
