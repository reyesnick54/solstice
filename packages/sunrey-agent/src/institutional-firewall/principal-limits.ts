import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';

export type PrincipalReservation = {
  readonly reservationId: string;
  readonly principalId: string;
  readonly institutionId: string;
  readonly currency: string;
  readonly amountMinor: bigint;
  readonly agentId: string;
  readonly createdAt: UtcInstant;
  readonly expiresAt: UtcInstant;
};

/**
 * Principal-level spending coordinator. Multiple agents serving one principal
 * share one aggregate bucket. Reservations are atomic per principal/currency.
 */
export class PrincipalAgentSpendingCoordinator {
  private readonly reservations = new Map<string, PrincipalReservation>();
  private readonly pendingByPrincipal = new Map<string, bigint>();
  private readonly locks = new Map<string, Promise<void>>();

  private async withLock<T>(key: string, fn: () => T | Promise<T>): Promise<T> {
    const prior = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(key, prior.then(() => gate));
    await prior;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  pendingTotal(principalId: string, institutionId: string, currency: string): bigint {
    const key = `${principalId}::${institutionId}::${currency}`;
    return this.pendingByPrincipal.get(key) ?? 0n;
  }

  async tryReserveAtomic(input: {
    readonly principalId: string;
    readonly institutionId: string;
    readonly currency: string;
    readonly amountMinor: bigint;
    readonly agentId: string;
    readonly now: UtcInstant;
    readonly expiresAt: UtcInstant;
    readonly dailyAggregateLimitMinor: bigint;
    readonly maxExposureMinor: bigint;
  }): Promise<
    | { readonly outcome: 'RESERVED'; readonly reservation: PrincipalReservation }
    | { readonly outcome: 'LIMIT_EXCEEDED'; readonly message: string }
  > {
    return this.withLock(`${input.principalId}::${input.institutionId}::${input.currency}`, () =>
      this.tryReserve(input),
    );
  }

  private tryReserve(input: {
    readonly principalId: string;
    readonly institutionId: string;
    readonly currency: string;
    readonly amountMinor: bigint;
    readonly agentId: string;
    readonly now: UtcInstant;
    readonly expiresAt: UtcInstant;
    readonly dailyAggregateLimitMinor: bigint;
    readonly maxExposureMinor: bigint;
  }):
    | { readonly outcome: 'RESERVED'; readonly reservation: PrincipalReservation }
    | { readonly outcome: 'LIMIT_EXCEEDED'; readonly message: string } {
    if (input.amountMinor <= 0n) {
      return Object.freeze({ outcome: 'LIMIT_EXCEEDED', message: 'amount must be positive' });
    }
    const key = `${input.principalId}::${input.institutionId}::${input.currency}`;
    const pending = this.pendingByPrincipal.get(key) ?? 0n;
    const next = pending + input.amountMinor;
    if (next > input.dailyAggregateLimitMinor) {
      return Object.freeze({
        outcome: 'LIMIT_EXCEEDED',
        message: 'principal daily aggregate would be exceeded by concurrent agents',
      });
    }
    if (next > input.maxExposureMinor) {
      return Object.freeze({
        outcome: 'LIMIT_EXCEEDED',
        message: 'principal maximum exposure would be exceeded',
      });
    }
    const reservationId = `prsv_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
    const reservation: PrincipalReservation = Object.freeze({
      reservationId,
      principalId: input.principalId,
      institutionId: input.institutionId,
      currency: input.currency,
      amountMinor: input.amountMinor,
      agentId: input.agentId,
      createdAt: input.now,
      expiresAt: input.expiresAt,
    });
    this.reservations.set(reservationId, reservation);
    this.pendingByPrincipal.set(key, next);
    return Object.freeze({ outcome: 'RESERVED', reservation });
  }

  release(reservationId: string): void {
    const row = this.reservations.get(reservationId);
    if (!row) {
      return;
    }
    const key = `${row.principalId}::${row.institutionId}::${row.currency}`;
    const pending = this.pendingByPrincipal.get(key) ?? 0n;
    const next = pending - row.amountMinor;
    this.pendingByPrincipal.set(key, next < 0n ? 0n : next);
    this.reservations.delete(reservationId);
  }
}