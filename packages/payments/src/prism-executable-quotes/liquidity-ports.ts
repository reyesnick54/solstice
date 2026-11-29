import type { UtcInstant } from '../../../domain/src/time.ts';
import type { Money } from '../../../money/src/money.ts';
import type { LiquiditySource } from './taxonomy.ts';

export type LiquidityAcquireResult =
  | { readonly ok: true; readonly externalRef: string | null; readonly uncertainExternal: boolean }
  | { readonly ok: false; readonly reason: string };

export type LiquidityReservationPort = {
  readonly source: LiquiditySource;
  acquireReservation(input: {
    readonly reservationId: string;
    readonly principalId: string;
    readonly assetOrCurrency: string;
    readonly amount: Money;
    readonly authority: string;
    readonly expiresAt: UtcInstant;
    readonly idempotencyKey: string;
  }): Promise<LiquidityAcquireResult>;
  releaseReservation(input: {
    readonly reservationId: string;
    readonly externalRef: string | null;
  }): Promise<{ readonly ok: boolean; readonly reason?: string }>;
  reconcileUncertain(input: {
    readonly reservationId: string;
    readonly externalRef: string | null;
  }): Promise<{ readonly state: 'CONFIRMED' | 'RELEASED' | 'DISPUTED' }>;
};

export type InMemoryLiquidityPool = {
  readonly source: LiquiditySource;
  readonly assetOrCurrency: string;
  availableMinor: bigint;
  reservedMinor: bigint;
};