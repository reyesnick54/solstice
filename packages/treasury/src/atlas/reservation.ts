import type { UtcInstant } from '../../../domain/src/time.ts';
import type { ExecutionAuthority } from '../../../permissions/src/execution-authority.ts';
import { asSpendabilityReservationId, type SpendabilityReservationId } from './ids.ts';

export type ActiveSpendabilityHold = {
  readonly reservationId: SpendabilityReservationId;
  readonly accountRef: string;
  readonly currency: string;
  readonly amountMinor: bigint;
  readonly decisionId: string;
  readonly createdAt: UtcInstant;
  readonly expiresAt: UtcInstant;
};

export type FundsReservationAuthorityPort = {
  readonly tryAcquire: (input: {
    readonly reservationId: SpendabilityReservationId;
    readonly accountRef: string;
    readonly currency: string;
    readonly amountMinor: bigint;
    readonly authority: ExecutionAuthority | null;
    readonly now: UtcInstant;
    readonly expiresAt: UtcInstant;
  }) =>
    | { readonly outcome: 'ACQUIRED'; readonly hold: ActiveSpendabilityHold }
    | { readonly outcome: 'INSUFFICIENT' | 'REJECTED'; readonly message: string };
  readonly release: (reservationId: SpendabilityReservationId) => void;
};

/**
 * In-memory atomic reservation coordinator for simulation.
 * Spendability assessment is not itself a reservation; this port acquires holds
 * only after an approved decision, under verified Execution Authority when required.
 */
export class SpendabilityReservationCoordinator implements FundsReservationAuthorityPort {
  private readonly holds = new Map<string, ActiveSpendabilityHold>();
  private readonly accountLocks = new Map<string, Promise<void>>();
  private readonly pendingByAccount = new Map<string, bigint>();

  private async withAccountLock<T>(accountRef: string, fn: () => T | Promise<T>): Promise<T> {
    const prior = this.accountLocks.get(accountRef) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.accountLocks.set(accountRef, prior.then(() => gate));
    await prior;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  pendingReservationTotal(accountRef: string, currency: string): bigint {
    const key = `${accountRef}::${currency}`;
    return this.pendingByAccount.get(key) ?? 0n;
  }

  tryAcquire(input: {
    readonly reservationId: SpendabilityReservationId;
    readonly accountRef: string;
    readonly currency: string;
    readonly amountMinor: bigint;
    readonly authority: ExecutionAuthority | null;
    readonly now: UtcInstant;
    readonly expiresAt: UtcInstant;
    readonly verifiedAvailableMinor: bigint;
  }):
    | { readonly outcome: 'ACQUIRED'; readonly hold: ActiveSpendabilityHold }
    | { readonly outcome: 'INSUFFICIENT' | 'REJECTED'; readonly message: string } {
    if (input.amountMinor <= 0n) {
      return Object.freeze({ outcome: 'REJECTED', message: 'reservation amount must be positive' });
    }
    if (!input.authority) {
      return Object.freeze({ outcome: 'REJECTED', message: 'reservation requires verified Execution Authority' });
    }

    const key = `${input.accountRef}::${input.currency}`;
    const existing = this.holds.get(input.reservationId);
    if (existing) {
      return Object.freeze({ outcome: 'ACQUIRED', hold: existing });
    }

    const pending = this.pendingByAccount.get(key) ?? 0n;
    const nextPending = pending + input.amountMinor;
    if (nextPending > input.verifiedAvailableMinor) {
      return Object.freeze({ outcome: 'INSUFFICIENT', message: 'concurrent reservations would overspend available funds' });
    }

    const hold: ActiveSpendabilityHold = Object.freeze({
      reservationId: input.reservationId,
      accountRef: input.accountRef,
      currency: input.currency,
      amountMinor: input.amountMinor,
      decisionId: input.authority.intentId,
      createdAt: input.now,
      expiresAt: input.expiresAt,
    });
    this.holds.set(input.reservationId, hold);
    this.pendingByAccount.set(key, nextPending);
    return Object.freeze({ outcome: 'ACQUIRED', hold });
  }

  async tryAcquireAtomic(input: Parameters<SpendabilityReservationCoordinator['tryAcquire']>[0]): Promise<
    ReturnType<SpendabilityReservationCoordinator['tryAcquire']>
  > {
    return this.withAccountLock(input.accountRef, () => this.tryAcquire(input));
  }

  release(reservationId: SpendabilityReservationId): void {
    const hold = this.holds.get(reservationId);
    if (!hold) {
      return;
    }
    const key = `${hold.accountRef}::${hold.currency}`;
    const pending = this.pendingByAccount.get(key) ?? 0n;
    const next = pending - hold.amountMinor;
    this.pendingByAccount.set(key, next < 0n ? 0n : next);
    this.holds.delete(reservationId);
  }
}

export function newSpendabilityReservationId(seed: string): SpendabilityReservationId {
  return asSpendabilityReservationId(`sres_${seed}`);
}