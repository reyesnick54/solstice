import type { PrismFundingReservationRef } from './types.ts';

/**
 * PRISM financial reservations (deposits, prefunding) are separate from productive capacity holds.
 */
export type PrismFundingReservationPort = {
  reserveFunding(input: {
    readonly principalRef: string;
    readonly amountMinor: string;
    readonly currency: string;
    readonly prismCapsuleRef?: string | null;
  }): Promise<PrismFundingReservationRef>;
  releaseFunding(fundingReservationId: string): Promise<void>;
};

export class InMemoryPrismFundingReservationPort implements PrismFundingReservationPort {
  private readonly active = new Map<string, PrismFundingReservationRef>();

  async reserveFunding(input: {
    readonly principalRef: string;
    readonly amountMinor: string;
    readonly currency: string;
    readonly prismCapsuleRef?: string | null;
  }): Promise<PrismFundingReservationRef> {
    const fundingReservationId = `pfr_${input.principalRef}_${input.amountMinor}`;
    const row: PrismFundingReservationRef = Object.freeze({
      fundingReservationId,
      amountMinor: input.amountMinor,
      currency: input.currency,
      prismCapsuleRef: input.prismCapsuleRef ?? null,
      separateFromCapacityReservation: true,
    });
    this.active.set(fundingReservationId, row);
    return row;
  }

  async releaseFunding(fundingReservationId: string): Promise<void> {
    this.active.delete(fundingReservationId);
  }
}