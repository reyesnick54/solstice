import type { CommercialAgreementBinding, ProductiveCapacityReservationV1, UtcIso } from './types.ts';
import { productiveCapacityCommitment, productiveCapacityHmacHex } from './crypto.ts';

export function bindCommercialAgreement(input: {
  readonly agreementId: string;
  readonly parties: readonly string[];
  readonly reservation: ProductiveCapacityReservationV1;
  readonly termsUtf8: string;
  readonly signedAt: UtcIso;
  readonly signingSecretUtf8: string;
}): CommercialAgreementBinding {
  const termsDigest = productiveCapacityCommitment({
    kind: 'COMMERCIAL_TERMS',
    reservationId: input.reservation.reservationId,
    offerRef: input.reservation.offerRef,
    quantity: input.reservation.reservedQuantity,
    bodyDigest: productiveCapacityHmacHex(input.signingSecretUtf8, input.termsUtf8),
  });
  return Object.freeze({
    agreementId: input.agreementId,
    agreementCommitment: productiveCapacityCommitment({
      kind: 'COMMERCIAL_AGREEMENT',
      agreementId: input.agreementId,
      termsDigest,
      parties: input.parties,
    }),
    parties: Object.freeze([...input.parties]),
    termsDigest,
    signedAt: input.signedAt,
  });
}

export function reservationMatchesAgreement(
  reservation: ProductiveCapacityReservationV1,
  agreement: CommercialAgreementBinding,
): boolean {
  return (
    reservation.commercialAgreementRef === agreement.agreementId &&
    agreement.termsDigest.length > 0
  );
}