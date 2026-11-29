import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import type { LiquidityReservationPort } from './liquidity-ports.ts';
import { PrismLiquidityReservationStore } from './reservation-store.ts';
import { authorizeQuoteForExecution, quoteExpired } from './quote-service.ts';
import type { ExecutableEconomicQuote, LiquidityReservation } from './types.ts';
import { freezeReservation } from './types.ts';
import type { ReservationLifecycleState } from './taxonomy.ts';

export type ReserveLiquidityInput = {
  readonly quote: ExecutableEconomicQuote;
  readonly now: UtcInstant;
  readonly principalId: string;
  readonly settlementCapsuleRef: string | null;
  readonly reservationAuthority: string;
  readonly idempotencyKey: string;
  readonly port: LiquidityReservationPort | null;
};

const ACTIVE_LIKE: readonly ReservationLifecycleState[] = [
  'REQUESTED',
  'CONFIRMED',
  'ACTIVE',
  'PARTIALLY_CONSUMED',
];

export class PrismLiquidityReservationService {
  readonly store: PrismLiquidityReservationStore;
  readonly now: () => UtcInstant;

  constructor(store: PrismLiquidityReservationStore, now: () => UtcInstant) {
    this.store = store;
    this.now = now;
  }

  async requestReservation(input: ReserveLiquidityInput): Promise<
    | { readonly ok: true; readonly reservation: LiquidityReservation }
    | { readonly ok: false; readonly reasons: readonly string[] }
  > {
    const existing = this.store.getByIdempotency(input.idempotencyKey);
    if (existing) {
      return { ok: true, reservation: existing };
    }

    const authReasons = authorizeQuoteForExecution(input.quote, input.now);
    if (authReasons.length > 0) {
      return { ok: false, reasons: authReasons };
    }
    if (input.quote.classification !== 'EXECUTABLE_UNRESERVED' && input.quote.classification !== 'EXECUTABLE_RESERVED') {
      return { ok: false, reasons: Object.freeze(['QUOTE_NOT_EXECUTABLE']) };
    }

    const lockKey = `${input.quote.liquiditySource}|${input.quote.sourceAsset}|${input.principalId}`;
    if (!this.store.tryAcquireLock(lockKey)) {
      return { ok: false, reasons: Object.freeze(['RESERVATION_CONTENTION']) };
    }

    try {
      const duplicateQuote = this.store.getByQuote(input.quote.quoteId);
      if (duplicateQuote && ACTIVE_LIKE.includes(duplicateQuote.lifecycle)) {
        return { ok: false, reasons: Object.freeze(['QUOTE_ALREADY_RESERVED']) };
      }

      const reservationId = randomUUID();
      let uncertainExternal = false;
      let externalRef: string | null = null;

      const poolTry = this.store.tryReserveFromPool(
        input.quote.liquiditySource,
        input.quote.sourceAsset,
        input.quote.sourceAmountMinor,
      );

      if (!poolTry.ok && input.port) {
        const acquired = await input.port.acquireReservation({
          reservationId,
          principalId: input.principalId,
          assetOrCurrency: input.quote.sourceAsset,
          amount: Money.fromMinorUnits(input.quote.sourceAmountMinor, input.quote.sourceAsset as never),
          authority: input.reservationAuthority,
          expiresAt: input.quote.expiresAt,
          idempotencyKey: input.idempotencyKey,
        });
        if (!acquired.ok) {
          return { ok: false, reasons: Object.freeze([acquired.reason]) };
        }
        externalRef = acquired.externalRef;
        uncertainExternal = acquired.uncertainExternal;
      } else if (!poolTry.ok) {
        return { ok: false, reasons: Object.freeze([poolTry.reason]) };
      }

      const lifecycle: ReservationLifecycleState = uncertainExternal ? 'REQUESTED' : 'ACTIVE';
      const row = freezeReservation(
        Object.freeze({
          reservationId,
          quoteId: input.quote.quoteId,
          settlementCapsuleRef: input.settlementCapsuleRef,
          authorizedPrincipal: input.principalId,
          assetOrCurrency: input.quote.sourceAsset,
          reservedQuantityMinor: input.quote.sourceAmountMinor,
          reservationAuthority: input.reservationAuthority,
          liquiditySource: input.quote.liquiditySource,
          externalProviderRef: externalRef,
          lifecycle,
          consumedQuantityMinor: 0n,
          creationTimestamp: input.now,
          expirationTimestamp: input.quote.expiresAt,
          releaseConditions: uncertainExternal ? 'PROVIDER_RECONCILIATION_REQUIRED' : 'EXPIRY_OR_EXECUTION',
          idempotencyKey: input.idempotencyKey,
          uncertainExternalCommit: uncertainExternal,
        }),
      );
      this.store.put(row);
      return { ok: true, reservation: row };
    } finally {
      this.store.releaseLock(lockKey);
    }
  }

  consumeReservation(reservationId: string, quantityMinor: bigint, principalId: string): LiquidityReservation | null {
    const row = this.store.get(reservationId);
    if (!row || row.authorizedPrincipal !== principalId) {
      return null;
    }
    if (row.lifecycle !== 'ACTIVE' && row.lifecycle !== 'PARTIALLY_CONSUMED') {
      return null;
    }
    if (Date.parse(this.now()) > Date.parse(row.expirationTimestamp)) {
      return null;
    }
    const nextConsumed = row.consumedQuantityMinor + quantityMinor;
    if (nextConsumed > row.reservedQuantityMinor) {
      return null;
    }
    const lifecycle: ReservationLifecycleState =
      nextConsumed === row.reservedQuantityMinor ? 'CONSUMED' : 'PARTIALLY_CONSUMED';
    const updated = freezeReservation(Object.freeze({ ...row, consumedQuantityMinor: nextConsumed, lifecycle }));
    this.store.put(updated);
    this.store.consumePool(row.liquiditySource, row.assetOrCurrency, quantityMinor);
    return updated;
  }

  releaseReservation(reservationId: string, principalId: string): LiquidityReservation | null {
    const row = this.store.get(reservationId);
    if (!row || row.authorizedPrincipal !== principalId) {
      return null;
    }
    if (row.uncertainExternalCommit && row.lifecycle === 'DISPUTED') {
      return null;
    }
    if (row.lifecycle === 'CONSUMED' || row.lifecycle === 'RELEASED') {
      return null;
    }
    const unreleased = row.reservedQuantityMinor - row.consumedQuantityMinor;
    this.store.releasePool(row.liquiditySource, row.assetOrCurrency, unreleased);
    const updated = freezeReservation(Object.freeze({ ...row, lifecycle: 'RELEASED' }));
    this.store.put(updated);
    return updated;
  }

  markExpired(reservationId: string): LiquidityReservation | null {
    const row = this.store.get(reservationId);
    if (!row) {
      return null;
    }
    if (row.uncertainExternalCommit) {
      const updated = freezeReservation(Object.freeze({ ...row, lifecycle: 'EXCEPTION' }));
      this.store.put(updated);
      return updated;
    }
    const updated = freezeReservation(Object.freeze({ ...row, lifecycle: 'EXPIRED' }));
    this.store.put(updated);
    return updated;
  }
}