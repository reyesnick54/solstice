import type { UtcInstant } from '../../../domain/src/time.ts';
import type { LiquidityReservation } from './types.ts';
import type { InMemoryLiquidityPool } from './liquidity-ports.ts';

export class PrismLiquidityReservationStore {
  private readonly quotes = new Map<string, string>();
  private readonly reservations = new Map<string, LiquidityReservation>();
  private readonly idempotency = new Map<string, string>();
  private readonly pools = new Map<string, InMemoryLiquidityPool>();
  private readonly locks = new Set<string>();

  registerPool(pool: InMemoryLiquidityPool): void {
    const key = poolKey(pool.source, pool.assetOrCurrency);
    this.pools.set(key, { ...pool });
  }

  getPool(source: InMemoryLiquidityPool['source'], asset: string): InMemoryLiquidityPool | undefined {
    return this.pools.get(poolKey(source, asset));
  }

  tryAcquireLock(key: string): boolean {
    if (this.locks.has(key)) {
      return false;
    }
    this.locks.add(key);
    return true;
  }

  releaseLock(key: string): void {
    this.locks.delete(key);
  }

  getByIdempotency(key: string): LiquidityReservation | undefined {
    const id = this.idempotency.get(key);
    return id ? this.reservations.get(id) : undefined;
  }

  put(reservation: LiquidityReservation): void {
    this.reservations.set(reservation.reservationId, reservation);
    this.idempotency.set(reservation.idempotencyKey, reservation.reservationId);
    this.quotes.set(reservation.quoteId, reservation.reservationId);
  }

  get(id: string): LiquidityReservation | undefined {
    return this.reservations.get(id);
  }

  getByQuote(quoteId: string): LiquidityReservation | undefined {
    const id = this.quotes.get(quoteId);
    return id ? this.reservations.get(id) : undefined;
  }

  list(): readonly LiquidityReservation[] {
    return [...this.reservations.values()];
  }

  /**
   * Atomically reserve quantity from an in-memory simulation liquidity pool (not Ledger).
   * External provider pools must be confirmed through LiquidityReservationPort first.
   */
  tryReserveFromPool(
    source: InMemoryLiquidityPool['source'],
    asset: string,
    quantityMinor: bigint,
  ): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
    const pool = this.getPool(source, asset);
    if (!pool) {
      return { ok: false, reason: 'pool_not_found' };
    }
    const available = pool.availableMinor - pool.reservedMinor;
    if (quantityMinor > available) {
      return { ok: false, reason: 'insufficient_pool_liquidity' };
    }
    pool.reservedMinor += quantityMinor;
    return { ok: true };
  }

  releasePool(source: InMemoryLiquidityPool['source'], asset: string, quantityMinor: bigint): void {
    const pool = this.getPool(source, asset);
    if (!pool) {
      return;
    }
    pool.reservedMinor = pool.reservedMinor > quantityMinor ? pool.reservedMinor - quantityMinor : 0n;
  }

  consumePool(
    source: InMemoryLiquidityPool['source'],
    asset: string,
    quantityMinor: bigint,
  ): void {
    const pool = this.getPool(source, asset);
    if (!pool) {
      return;
    }
    pool.reservedMinor = pool.reservedMinor > quantityMinor ? pool.reservedMinor - quantityMinor : 0n;
    pool.availableMinor = pool.availableMinor > quantityMinor ? pool.availableMinor - quantityMinor : 0n;
  }

  hydrateAfterRestart(rows: readonly LiquidityReservation[], now: UtcInstant): void {
    for (const row of rows) {
      if (row.uncertainExternalCommit && (row.lifecycle === 'ACTIVE' || row.lifecycle === 'CONFIRMED')) {
        this.put(
          Object.freeze({
            ...row,
            lifecycle: 'DISPUTED',
          }),
        );
        continue;
      }
      if (row.lifecycle === 'ACTIVE' && Date.parse(now) > Date.parse(row.expirationTimestamp)) {
        this.put(Object.freeze({ ...row, lifecycle: 'EXCEPTION' }));
        continue;
      }
      this.put(row);
    }
  }
}

function poolKey(source: InMemoryLiquidityPool['source'], asset: string): string {
  return `${source}|${asset}`;
}