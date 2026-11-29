import type { ProductiveCapacityReservationV1 } from './types.ts';
import { productiveCapacityCommitment } from './crypto.ts';

export type CapacityPeiTermsDigest = {
  readonly digest: string;
  readonly reservationId: string;
  readonly offerRef: string;
  readonly quantity: string;
  readonly unit: string;
  readonly windowStart: string;
  readonly windowEnd: string;
};

/**
 * Binds Proof of Economic Intent to exact productive capacity reservation terms.
 * PEI does not issue Execution Authority and does not post journals.
 */
export function buildCapacityPeiTermsDigest(reservation: ProductiveCapacityReservationV1): CapacityPeiTermsDigest {
  const digest = productiveCapacityCommitment({
    kind: 'CAPACITY_PEI_TERMS',
    schema: reservation.schema,
    reservationId: reservation.reservationId,
    offerRef: reservation.offerRef,
    quantity: reservation.reservedQuantity,
    unit: reservation.unit,
    windowStart: reservation.reservedServiceWindowStart,
    windowEnd: reservation.reservedServiceWindowEnd,
    principal: reservation.requestingPrincipalRef,
    fundingRef: reservation.requiredFundingReservationRef,
  });
  return Object.freeze({
    digest,
    reservationId: reservation.reservationId,
    offerRef: reservation.offerRef,
    quantity: reservation.reservedQuantity,
    unit: reservation.unit,
    windowStart: reservation.reservedServiceWindowStart,
    windowEnd: reservation.reservedServiceWindowEnd,
  });
}

export function peiRefMatchesReservation(
  reservation: ProductiveCapacityReservationV1,
  proofRef: string,
  termsDigest: string,
): boolean {
  return reservation.proofOfEconomicIntentRef === proofRef && buildCapacityPeiTermsDigest(reservation).digest === termsDigest;
}