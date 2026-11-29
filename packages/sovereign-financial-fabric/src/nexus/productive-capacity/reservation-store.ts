import type { ProductiveCapacityOfferV1, ProductiveCapacityReservationV1 } from './types.ts';

export type OfferLedgerSlice = {
  readonly offerId: string;
  readonly commerciallyAvailable: bigint;
  readonly reservedConfirmed: bigint;
  readonly reservedProvisional: bigint;
  readonly overbookingAllowed: boolean;
};

export class ProductiveCapacityReservationStore {
  private readonly reservations = new Map<string, ProductiveCapacityReservationV1>();
  private readonly byOffer = new Map<string, Set<string>>();
  private readonly offerOverrides = new Map<string, ProductiveCapacityOfferV1>();

  putReservation(reservation: ProductiveCapacityReservationV1): void {
    this.reservations.set(reservation.reservationId, reservation);
    const set = this.byOffer.get(reservation.offerRef) ?? new Set<string>();
    set.add(reservation.reservationId);
    this.byOffer.set(reservation.offerRef, set);
  }

  getReservation(id: string): ProductiveCapacityReservationV1 | undefined {
    return this.reservations.get(id);
  }

  listReservations(): readonly ProductiveCapacityReservationV1[] {
    return Object.freeze([...this.reservations.values()]);
  }

  listByOffer(offerId: string): readonly ProductiveCapacityReservationV1[] {
    const ids = this.byOffer.get(offerId);
    if (!ids) {
      return Object.freeze([]);
    }
    return Object.freeze([...ids].map((id) => this.reservations.get(id)!).filter(Boolean));
  }

  setOfferSnapshot(offer: ProductiveCapacityOfferV1): void {
    this.offerOverrides.set(offer.offerId, offer);
  }

  getOfferSnapshot(offerId: string): ProductiveCapacityOfferV1 | undefined {
    return this.offerOverrides.get(offerId);
  }

  aggregateLedger(offer: ProductiveCapacityOfferV1): OfferLedgerSlice {
    const rows = this.listByOffer(offer.offerId);
    let reservedConfirmed = 0n;
    let reservedProvisional = 0n;
    for (const row of rows) {
      const qty = BigInt(row.reservedQuantity);
      if (
        row.reservationStatus === 'CONFIRMED' ||
        row.reservationStatus === 'ACTIVE' ||
        row.reservationStatus === 'PARTIALLY_CONSUMED'
      ) {
        reservedConfirmed += qty;
      } else if (
        row.reservationStatus === 'PROVISIONALLY_RESERVED' ||
        row.reservationStatus === 'PROVIDER_CONFIRMATION_PENDING'
      ) {
        reservedProvisional += qty;
      }
    }
    return Object.freeze({
      offerId: offer.offerId,
      commerciallyAvailable: BigInt(offer.availableQuantity),
      reservedConfirmed,
      reservedProvisional,
      overbookingAllowed: offer.applicableRestrictions.includes('QUALIFIED_OVERBOOKING'),
    });
  }
}