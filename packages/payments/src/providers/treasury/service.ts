import { createHash } from 'node:crypto';
import type { CanonicalRailStatus } from '../../rail-types.ts';
import {
  isValidIban,
  minorToDecimal,
  type PayoutCorridor,
  type ProviderBalance,
  type TreasuryPayoutProvider,
} from './types.ts';

/**
 * Company treasury payouts: SunRey Technology Inc. sending its own money to
 * registered team members through Nium or Airwallex (live capabilities
 * treasury.payouts.nium and treasury.payouts.airwallex, ADR-0048).
 * Each recipient is bound to one provider at registration.
 *
 * Order of control for every payout:
 *   request -> deterministic limits -> second-person approval -> Kernel port
 *   -> one send with a deterministic idempotency id -> status only from the provider.
 * Ambiguous sends are looked up, never re-sent. Every decision is hash-chained.
 */

export type PayoutKernelPort = (input: {
  readonly payoutId: string;
  readonly recipientId: string;
  readonly countryCode: string;
  readonly currency: string;
  readonly amountMinor: bigint;
  readonly requestedBy: string;
  readonly approvedBy: string;
}) => { readonly allowed: boolean; readonly authorityId: string | null; readonly reason: string };

export type TreasuryPayoutLimits = {
  /** Largest single payout per currency, in minor units. A currency missing here cannot be paid. */
  readonly maxPerPayoutMinor: Readonly<Record<string, bigint>>;
  readonly maxPayoutsPerDay: number;
  /** A second person must approve unless set to false. */
  readonly requireSecondApprover: boolean;
};

/** Starting proposals for the team beta (about USD 500 equivalent per payout). */
export const DEFAULT_TREASURY_PAYOUT_LIMITS: TreasuryPayoutLimits = Object.freeze({
  maxPerPayoutMinor: Object.freeze({ USD: 50_000n, GBP: 40_000n, EUR: 46_000n, SAR: 187_500n, BHD: 188_000n }),
  maxPayoutsPerDay: 20,
  requireSecondApprover: true,
});

export type TeamRecipientInput = {
  readonly recipientId: string;
  readonly name: string;
  readonly email: string | null;
  readonly countryCode: string;
  /** Account number, or IBAN for IBAN corridors. */
  readonly account: string;
  readonly routingCode: string | null;
  /** Provider to pay this recipient through; defaults to the first provider with confirmed coverage for the country. */
  readonly provider?: string;
};

export type TeamRecipient = {
  readonly recipientId: string;
  readonly provider: string;
  readonly name: string;
  readonly countryCode: string;
  readonly currency: string;
  readonly accountMasked: string;
  readonly beneficiaryId: string | null;
  readonly state: 'REGISTERED' | 'FAILED';
  readonly problem: string | null;
};

export type PayoutState =
  | 'PENDING_APPROVAL'
  | 'REFUSED'
  | 'SENDING'
  | 'UNKNOWN'
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'RETURNED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'NOT_PLACED';

export type Payout = {
  readonly payoutId: string;
  readonly provider: string;
  readonly recipientId: string;
  readonly countryCode: string;
  readonly currency: string;
  readonly amountMinor: string;
  readonly amountDisplay: string;
  readonly purposeCode: string;
  readonly memo: string | null;
  readonly requestedBy: string;
  readonly approvedBy: string | null;
  readonly authorityId: string | null;
  readonly state: PayoutState;
  readonly providerStatus: string | null;
  readonly providerReference: string | null;
  readonly problem: string | null;
  readonly requestedAt: string;
  readonly updatedAt: string;
};

export type TreasuryEvent = {
  readonly seq: number;
  readonly at: string;
  readonly kind: string;
  readonly actor: string;
  readonly detail: Readonly<Record<string, string>>;
  readonly prevHash: string;
  readonly hash: string;
};

const TERMINAL_STATES = new Set<PayoutState>(['REFUSED', 'RETURNED', 'REJECTED', 'CANCELLED', 'NOT_PLACED']);
/** PAID can still be reversed by the receiving bank (both providers document this), so it is re-checked for a while. */
const PAID_RECHECK_MS = 7 * 24 * 60 * 60 * 1000;

function canonicalToState(status: CanonicalRailStatus): PayoutState {
  switch (status) {
    case 'SETTLED':
      return 'PAID';
    case 'RETURNED':
      return 'RETURNED';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'REJECTED':
      return 'REJECTED';
    case 'PENDING':
    case 'ACCEPTED':
      return 'PENDING';
    case 'PROCESSING':
      return 'PROCESSING';
    default:
      return 'UNKNOWN';
  }
}

function mask(account: string): string {
  const clean = account.replace(/\s+/g, '');
  return clean.length <= 4 ? '****' : `${'*'.repeat(Math.min(clean.length - 4, 8))}${clean.slice(-4)}`;
}

export class TreasuryPayoutService {
  private readonly providers: ReadonlyMap<string, TreasuryPayoutProvider>;
  private readonly kernel: PayoutKernelPort;
  private readonly now: () => string;
  private readonly limits: TreasuryPayoutLimits;
  private readonly absentGraceMs: number;
  private readonly recipients = new Map<string, TeamRecipient>();
  private readonly payouts = new Map<string, Payout>();
  private readonly unknownSince = new Map<string, string>();
  private readonly events: TreasuryEvent[] = [];
  private killSwitch = false;
  private readonly lastBalances = new Map<string, readonly ProviderBalance[]>();

  constructor(input: {
    /** In order of preference: a recipient defaults to the first provider with confirmed coverage for their country. */
    readonly providers: readonly TreasuryPayoutProvider[];
    readonly kernel: PayoutKernelPort;
    readonly now: () => string;
    readonly limits?: TreasuryPayoutLimits;
    readonly absentGraceMs?: number;
  }) {
    if (input.providers.length === 0) throw new Error('at least one payout provider is required');
    this.providers = new Map(input.providers.map((p) => [p.providerId, p]));
    this.kernel = input.kernel;
    this.now = input.now;
    this.limits = input.limits ?? DEFAULT_TREASURY_PAYOUT_LIMITS;
    this.absentGraceMs = input.absentGraceMs ?? 120_000;
  }

  // ---------- recipients ----------

  async registerRecipient(input: TeamRecipientInput, actor: string): Promise<TeamRecipient> {
    const chosen = this.pickProvider(input.countryCode, input.provider);
    const corridor = chosen?.corridor(input.countryCode) ?? null;
    const fail = (problem: string): TeamRecipient => {
      const r: TeamRecipient = {
        recipientId: input.recipientId,
        provider: chosen?.providerId ?? input.provider ?? '',
        name: input.name,
        countryCode: input.countryCode,
        currency: corridor?.currency ?? '',
        accountMasked: mask(input.account),
        beneficiaryId: null,
        state: 'FAILED',
        problem,
      };
      this.recipients.set(input.recipientId, r);
      this.log('RECIPIENT_REFUSED', actor, { recipientId: input.recipientId, problem });
      return r;
    };
    if (input.provider && !this.providers.has(input.provider)) return fail(`unknown provider ${input.provider}`);
    if (!chosen || !corridor) {
      return fail(`no payout corridor for ${input.countryCode}${input.provider ? ` with ${input.provider}` : ''}`);
    }
    const problem = this.validateAccount(corridor, input);
    if (problem) return fail(problem);

    const created = await chosen.createBeneficiary({
      recipientId: input.recipientId,
      name: input.name,
      email: input.email,
      corridor,
      account: input.account,
      routingCode: input.routingCode,
    });
    if (!created.ok) return fail(`${chosen.providerId}: ${created.message}`);
    const recipient: TeamRecipient = {
      recipientId: input.recipientId,
      provider: chosen.providerId,
      name: input.name,
      countryCode: corridor.countryCode,
      currency: corridor.currency,
      accountMasked: mask(input.account),
      beneficiaryId: created.beneficiaryId,
      state: 'REGISTERED',
      problem: null,
    };
    this.recipients.set(input.recipientId, recipient);
    this.log('RECIPIENT_REGISTERED', actor, {
      recipientId: input.recipientId,
      provider: chosen.providerId,
      country: corridor.countryCode,
      currency: corridor.currency,
      account: recipient.accountMasked,
      coverageConfirmed: String(corridor.coverageConfirmed),
    });
    return recipient;
  }

  // ---------- payouts ----------

  async requestPayout(
    input: {
      readonly payoutId: string;
      readonly recipientId: string;
      readonly amountMinor: bigint;
      readonly purposeCode: string;
      readonly memo?: string;
    },
    requestedBy: string,
  ): Promise<Payout> {
    const existing = this.payouts.get(input.payoutId);
    if (existing) return existing; // same payout id: never a second payout

    const recipient = this.recipients.get(input.recipientId);
    const corridor = recipient ? (this.providers.get(recipient.provider)?.corridor(recipient.countryCode) ?? null) : null;
    const base: Payout = {
      payoutId: input.payoutId,
      provider: recipient?.provider ?? '',
      recipientId: input.recipientId,
      countryCode: recipient?.countryCode ?? '',
      currency: recipient?.currency ?? '',
      amountMinor: input.amountMinor.toString(),
      amountDisplay: corridor ? `${minorToDecimal(input.amountMinor, corridor.minorDecimals)} ${corridor.currency}` : '',
      purposeCode: input.purposeCode,
      memo: input.memo ?? null,
      requestedBy,
      approvedBy: null,
      authorityId: null,
      state: 'PENDING_APPROVAL',
      providerStatus: null,
      providerReference: null,
      problem: null,
      requestedAt: this.now(),
      updatedAt: this.now(),
    };

    const reasons = this.limitReasons(base, recipient ?? null);
    if (reasons.length > 0) {
      const refused = this.put({ ...base, state: 'REFUSED', problem: reasons.join(',') });
      this.log('PAYOUT_REFUSED', requestedBy, { payoutId: input.payoutId, reasons: reasons.join(',') });
      return refused;
    }
    this.put(base);
    this.log('PAYOUT_REQUESTED', requestedBy, {
      payoutId: input.payoutId,
      recipientId: input.recipientId,
      amount: base.amountDisplay,
      purposeCode: input.purposeCode,
    });
    if (!this.limits.requireSecondApprover) return this.authorizeAndSend(input.payoutId, requestedBy);
    return base;
  }

  async approve(payoutId: string, approver: string): Promise<Payout | null> {
    const payout = this.payouts.get(payoutId);
    if (!payout || payout.state !== 'PENDING_APPROVAL') return payout ?? null;
    if (this.limits.requireSecondApprover && approver === payout.requestedBy) {
      this.log('APPROVAL_REFUSED', approver, { payoutId, reason: 'requester cannot approve their own payout' });
      return payout;
    }
    return this.authorizeAndSend(payoutId, approver);
  }

  reject(payoutId: string, approver: string, reason: string): Payout | null {
    const payout = this.payouts.get(payoutId);
    if (!payout || payout.state !== 'PENDING_APPROVAL') return payout ?? null;
    this.log('APPROVAL_REJECTED', approver, { payoutId, reason });
    return this.put({ ...payout, state: 'REFUSED', approvedBy: approver, problem: `rejected: ${reason}` });
  }

  engageKillSwitch(actor: string, reason: string): void {
    this.killSwitch = true;
    for (const p of this.payouts.values()) {
      if (p.state === 'PENDING_APPROVAL') this.put({ ...p, state: 'REFUSED', problem: 'kill switch engaged' });
    }
    this.log('KILL_SWITCH_ENGAGED', actor, { reason });
  }

  releaseKillSwitch(actor: string, reason: string): void {
    this.killSwitch = false;
    this.log('KILL_SWITCH_RELEASED', actor, { reason });
  }

  /** Refreshes every open payout from its provider, and each provider's balances. */
  async sync(): Promise<{ readonly refreshed: number; readonly problems: readonly string[] }> {
    const problems: string[] = [];
    let refreshed = 0;
    for (const payout of [...this.payouts.values()]) {
      if (TERMINAL_STATES.has(payout.state) || payout.state === 'PENDING_APPROVAL') continue;
      if (payout.state === 'PAID' && Date.parse(this.now()) - Date.parse(payout.requestedAt) > PAID_RECHECK_MS) continue;
      const provider = this.providers.get(payout.provider);
      if (!provider) {
        problems.push(`${payout.payoutId}: provider ${payout.provider} is not configured`);
        continue;
      }
      const found = await provider.lookup(payout.payoutId);
      if (found.kind === 'FOUND') {
        let state = canonicalToState(found.status);
        // A failure after PAID is a return by the receiving bank.
        if (payout.state === 'PAID' && state === 'REJECTED') state = 'RETURNED';
        this.unknownSince.delete(payout.payoutId);
        if (state !== payout.state || found.providerStatus !== payout.providerStatus) {
          this.put({
            ...payout,
            state,
            providerStatus: found.providerStatus,
            providerReference: found.providerReference ?? payout.providerReference,
          });
          this.log('PAYOUT_STATUS', 'system', {
            payoutId: payout.payoutId,
            provider: payout.provider,
            from: payout.state,
            to: state,
            providerStatus: found.providerStatus,
          });
        }
        refreshed += 1;
      } else if (found.kind === 'ABSENT') {
        const since = this.unknownSince.get(payout.payoutId);
        if (!since) {
          problems.push(`${payout.payoutId}: ${payout.provider} no longer lists a payout it accepted; needs a person to check`);
        } else if (Date.parse(this.now()) - Date.parse(since) >= this.absentGraceMs) {
          this.unknownSince.delete(payout.payoutId);
          this.put({ ...payout, state: 'NOT_PLACED', problem: `${payout.provider} confirmed no such payout after the grace period` });
          this.log('PAYOUT_NOT_PLACED', 'system', { payoutId: payout.payoutId });
          refreshed += 1;
        }
      } else {
        problems.push(`${payout.payoutId}: ${found.message}`);
      }
    }
    for (const provider of this.providers.values()) {
      const balances = await provider.balances();
      if ('error' in balances) problems.push(`${provider.providerId} balance: ${balances.error}`);
      else this.lastBalances.set(provider.providerId, balances);
    }
    for (const problem of problems) this.log('PROVIDER_PROBLEM', 'system', { detail: problem });
    return { refreshed, problems };
  }

  snapshot() {
    return {
      asOf: this.now(),
      killSwitchEngaged: this.killSwitch,
      balances: Object.fromEntries(this.lastBalances),
      recipients: [...this.recipients.values()],
      payouts: [...this.payouts.values()].sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)),
      pendingApprovals: [...this.payouts.values()].filter((p) => p.state === 'PENDING_APPROVAL'),
      recentEvents: this.events.slice(-50),
    };
  }

  payout(payoutId: string): Payout | null {
    return this.payouts.get(payoutId) ?? null;
  }

  verifyEventLog(): boolean {
    let prev = 'genesis';
    for (const e of this.events) {
      if (e.prevHash !== prev || e.hash !== this.hash(e)) return false;
      prev = e.hash;
    }
    return true;
  }

  // ---------- internals ----------

  private async authorizeAndSend(payoutId: string, approver: string): Promise<Payout> {
    let payout = this.payouts.get(payoutId)!;
    const recipient = this.recipients.get(payout.recipientId);
    const reasons = this.limitReasons(payout, recipient ?? null, payoutId);
    if (reasons.length > 0) {
      this.log('PAYOUT_REFUSED', approver, { payoutId, reasons: reasons.join(',') });
      return this.put({ ...payout, state: 'REFUSED', approvedBy: approver, problem: reasons.join(',') });
    }
    const decision = this.kernel({
      payoutId,
      recipientId: payout.recipientId,
      countryCode: payout.countryCode,
      currency: payout.currency,
      amountMinor: BigInt(payout.amountMinor),
      requestedBy: payout.requestedBy,
      approvedBy: approver,
    });
    this.log('KERNEL_DECISION', 'kernel', { payoutId, allowed: String(decision.allowed), reason: decision.reason });
    if (!decision.allowed || !decision.authorityId) {
      // The Kernel's refusal is returned unchanged; nothing is sent.
      return this.put({ ...payout, state: 'REFUSED', approvedBy: approver, problem: `kernel: ${decision.reason}` });
    }
    payout = this.put({ ...payout, state: 'SENDING', approvedBy: approver, authorityId: decision.authorityId });

    const provider = this.providers.get(payout.provider)!;
    const corridor = provider.corridor(payout.countryCode)!;
    const result = await provider.sendPayout({
      payoutId,
      beneficiaryId: recipient!.beneficiaryId!,
      corridor,
      amountMinor: BigInt(payout.amountMinor),
      purposeCode: payout.purposeCode,
      memo: payout.memo,
    });
    switch (result.outcome) {
      case 'ACCEPTED':
        this.log('PAYOUT_SENT', 'system', { payoutId, provider: payout.provider, reference: result.providerReference });
        payout = this.put({ ...payout, state: 'PENDING', providerReference: result.providerReference });
        break;
      case 'REJECTED':
        this.log('PAYOUT_REJECTED_BY_PROVIDER', 'system', { payoutId, provider: payout.provider, message: result.message });
        payout = this.put({ ...payout, state: 'REJECTED', problem: result.message });
        break;
      case 'NOT_SENT':
        this.log('PAYOUT_NOT_SENT', 'system', { payoutId, message: result.message });
        payout = this.put({ ...payout, state: 'NOT_PLACED', problem: result.message });
        break;
      case 'AMBIGUOUS':
        this.log('PAYOUT_OUTCOME_UNKNOWN', 'system', { payoutId, message: result.message });
        this.unknownSince.set(payoutId, this.now());
        payout = this.put({ ...payout, state: 'UNKNOWN', problem: result.message });
        break;
    }
    await this.sync();
    return this.payouts.get(payoutId)!;
  }

  private limitReasons(payout: Payout, recipient: TeamRecipient | null, selfId: string | null = null): string[] {
    const reasons: string[] = [];
    if (this.killSwitch) reasons.push('KILL_SWITCH_ENGAGED');
    if (!recipient) reasons.push('RECIPIENT_NOT_REGISTERED');
    else if (recipient.state !== 'REGISTERED' || !recipient.beneficiaryId) reasons.push('RECIPIENT_NOT_REGISTERED');
    else if (!this.providers.has(recipient.provider)) reasons.push('PROVIDER_NOT_CONFIGURED');
    const amount = BigInt(payout.amountMinor);
    if (amount <= 0n) reasons.push('AMOUNT_NOT_POSITIVE');
    const cap = this.limits.maxPerPayoutMinor[payout.currency];
    if (recipient && cap === undefined) reasons.push('CURRENCY_NOT_ENABLED');
    else if (cap !== undefined && amount > cap) reasons.push('ABOVE_PER_PAYOUT_LIMIT');
    // Purpose codes are provider-specific (e.g. Nium IR codes, Airwallex reason values).
    if (!/^[A-Za-z0-9_]{2,40}$/.test(payout.purposeCode)) reasons.push('PURPOSE_CODE_REQUIRED');
    const day = this.now().slice(0, 10);
    const sentToday = [...this.payouts.values()].filter(
      (p) => p.payoutId !== selfId && p.requestedAt.startsWith(day) && !['PENDING_APPROVAL', 'REFUSED'].includes(p.state),
    ).length;
    if (sentToday >= this.limits.maxPayoutsPerDay) reasons.push('DAILY_PAYOUT_LIMIT');
    return reasons;
  }

  private pickProvider(countryCode: string, requested: string | undefined): TreasuryPayoutProvider | null {
    if (requested) {
      const provider = this.providers.get(requested);
      return provider && provider.corridor(countryCode) ? provider : null;
    }
    // By default only a provider whose coverage for this route is confirmed;
    // an unconfirmed route must be chosen explicitly.
    for (const provider of this.providers.values()) if (provider.corridor(countryCode)?.coverageConfirmed) return provider;
    return null;
  }

  private validateAccount(corridor: PayoutCorridor, input: TeamRecipientInput): string | null {
    const account = input.account.replace(/\s+/g, '').toUpperCase();
    if (corridor.account === 'IBAN') {
      if (!corridor.iban || !account.startsWith(corridor.iban.prefix) || account.length !== corridor.iban.length) {
        return `IBAN must start ${corridor.iban?.prefix} and be ${corridor.iban?.length} characters`;
      }
      if (!isValidIban(account)) return 'IBAN check digits are wrong';
    } else if (!/^[A-Z0-9]{4,34}$/.test(account)) {
      return 'account number looks wrong';
    }
    if (corridor.routing) {
      const code = (input.routingCode ?? '').replace(/\s+/g, '').toUpperCase();
      if (!corridor.routing.pattern.test(code)) return `${corridor.routing.label} is required`;
    }
    return null;
  }

  private put(payout: Payout): Payout {
    const next = Object.freeze({ ...payout, updatedAt: this.now() });
    this.payouts.set(payout.payoutId, next);
    return next;
  }

  private hash(e: Omit<TreasuryEvent, 'hash'> | TreasuryEvent): string {
    const { seq, at, kind, actor, detail, prevHash } = e;
    return createHash('sha256').update(JSON.stringify({ seq, at, kind, actor, detail, prevHash })).digest('hex');
  }

  private log(kind: string, actor: string, detail: Record<string, string>): void {
    const prevHash = this.events.at(-1)?.hash ?? 'genesis';
    const base = { seq: this.events.length + 1, at: this.now(), kind, actor, detail: Object.freeze({ ...detail }), prevHash };
    this.events.push(Object.freeze({ ...base, hash: this.hash(base) }));
  }
}

