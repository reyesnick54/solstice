import type { UtcInstant } from '../../../domain/src/time.ts';
import type { Money } from '../../../money/src/money.ts';
import type { LiquidityAcquireResult, LiquidityReservationPort } from './liquidity-ports.ts';
import type { LiquiditySource } from './taxonomy.ts';

export class SimulatedExternalLiquidityPort implements LiquidityReservationPort {
  readonly confirmed = new Map<string, bigint>();
  readonly uncertainIds = new Set<string>();
  readonly source: LiquiditySource;
  readonly failIds: readonly string[];
  readonly uncertain: boolean;

  constructor(source: LiquiditySource, failIds: readonly string[] = [], uncertain = false) {
    this.source = source;
    this.failIds = failIds;
    this.uncertain = uncertain;
  }

  async acquireReservation(input: {
    readonly reservationId: string;
    readonly principalId: string;
    readonly assetOrCurrency: string;
    readonly amount: Money;
    readonly authority: string;
    readonly expiresAt: UtcInstant;
    readonly idempotencyKey: string;
  }): Promise<LiquidityAcquireResult> {
    if (this.failIds.includes(input.idempotencyKey)) {
      return { ok: false, reason: 'provider_reservation_mismatch' };
    }
    this.confirmed.set(input.reservationId, input.amount.minorUnits);
    if (this.uncertain) {
      this.uncertainIds.add(input.reservationId);
    }
    return {
      ok: true,
      externalRef: `sim-ext:${input.reservationId}`,
      uncertainExternal: this.uncertain,
    };
  }

  async releaseReservation(): Promise<{ readonly ok: boolean }> {
    return { ok: true };
  }

  async reconcileUncertain(input: {
    readonly reservationId: string;
  }): Promise<{ readonly state: 'CONFIRMED' | 'RELEASED' | 'DISPUTED' }> {
    if (this.uncertainIds.has(input.reservationId)) {
      return { state: 'CONFIRMED' };
    }
    return { state: 'DISPUTED' };
  }
}