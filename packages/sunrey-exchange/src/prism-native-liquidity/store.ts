import type { LiquidityReservation, MarketMakingCapitalAllocation } from './types.ts';
import type { LiquidityProviderRegistry } from './registry.ts';

export type NativeLiquidityPersistenceSnapshot = {
  readonly schema: 'sunrey.sff3.prism.native-liquidity.snapshot.v1';
  readonly reservations: readonly LiquidityReservation[];
  readonly capitalAllocations: readonly MarketMakingCapitalAllocation[];
  readonly providerIds: readonly string[];
  readonly mandateIds: readonly string[];
};

export class NativeLiquidityStore {
  readonly reservations = new Map<string, LiquidityReservation>();
  readonly capitalAllocations = new Map<string, MarketMakingCapitalAllocation>();

  saveReservation(reservation: LiquidityReservation): void {
    this.reservations.set(reservation.reservationId, Object.freeze({ ...reservation }));
  }

  snapshot(registry: LiquidityProviderRegistry): NativeLiquidityPersistenceSnapshot {
    return Object.freeze({
      schema: 'sunrey.sff3.prism.native-liquidity.snapshot.v1',
      reservations: Object.freeze([...this.reservations.values()]),
      capitalAllocations: Object.freeze([...this.capitalAllocations.values()]),
      providerIds: Object.freeze([...registry.providers.keys()]),
      mandateIds: Object.freeze([...registry.mandates.keys()]),
    });
  }

  restore(snapshot: NativeLiquidityPersistenceSnapshot, registry: LiquidityProviderRegistry): void {
    this.reservations.clear();
    for (const row of snapshot.reservations) {
      this.reservations.set(row.reservationId, row);
    }
    this.capitalAllocations.clear();
    for (const row of snapshot.capitalAllocations) {
      this.capitalAllocations.set(row.allocationId, row);
    }
    void registry;
  }
}