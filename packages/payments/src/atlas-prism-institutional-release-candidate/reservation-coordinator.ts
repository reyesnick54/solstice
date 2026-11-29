/**
 * Unified financial reservation coordination (simulation).
 * Prevents double reservation across institutional, fiat, native, exchange, and provider liquidity.
 */

export type ReservationDomain =
  | 'INSTITUTIONAL_BANK'
  | 'SUNREY_FIAT'
  | 'NATIVE_CUSTODY'
  | 'EXCHANGE_ORDER'
  | 'EXTERNAL_PROVIDER_LIQUIDITY'
  | 'INSTITUTIONAL_TREASURY';

export type UnifiedReservationRecord = {
  readonly reservationId: string;
  readonly correlationId: string;
  readonly domain: ReservationDomain;
  readonly assetRef: string;
  readonly amountMinor: bigint;
  readonly ownerPackage: string;
  readonly active: boolean;
};

export class UnifiedReservationCoordinator {
  readonly #rows = new Map<string, UnifiedReservationRecord>();

  reserve(input: Omit<UnifiedReservationRecord, 'active'>): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
    const collision = [...this.#rows.values()].find(
      (row) =>
        row.active &&
        row.correlationId === input.correlationId &&
        row.domain === input.domain &&
        row.assetRef === input.assetRef,
    );
    if (collision) {
      return Object.freeze({ ok: false, reason: 'DUPLICATE_RESERVATION_DOMAIN' });
    }
    if (this.#rows.has(input.reservationId)) {
      return Object.freeze({ ok: false, reason: 'RESERVATION_ID_COLLISION' });
    }
    this.#rows.set(
      input.reservationId,
      Object.freeze({
        ...input,
        active: true,
      }),
    );
    return Object.freeze({ ok: true });
  }

  release(reservationId: string): boolean {
    const row = this.#rows.get(reservationId);
    if (!row || !row.active) {
      return false;
    }
    this.#rows.set(reservationId, Object.freeze({ ...row, active: false }));
    return true;
  }

  listActiveByCorrelation(correlationId: string): readonly UnifiedReservationRecord[] {
    return Object.freeze([...this.#rows.values()].filter((row) => row.active && row.correlationId === correlationId));
  }

  snapshot(): readonly UnifiedReservationRecord[] {
    return Object.freeze([...this.#rows.values()]);
  }

  restore(rows: readonly UnifiedReservationRecord[]): void {
    this.#rows.clear();
    for (const row of rows) {
      this.#rows.set(row.reservationId, Object.freeze({ ...row }));
    }
  }
}