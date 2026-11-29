import type { CapacityDashboardSnapshot, ProductiveCapacityOfferV1 } from './types.ts';
import type { ProductiveCapacityReservationStore } from './reservation-store.ts';

export function buildCapacityDashboardSnapshot(input: {
  readonly offers: readonly ProductiveCapacityOfferV1[];
  readonly store: ProductiveCapacityReservationStore;
  readonly failureCount: number;
  readonly capturedAt: string;
}): CapacityDashboardSnapshot {
  let advertised = 0n;
  let verified = 0n;
  let confirmed = 0n;
  const reliability: Record<string, number> = {};

  for (const offer of input.offers) {
    if (offer.offerStatus !== 'ACTIVE') {
      continue;
    }
    advertised += BigInt(offer.availableQuantity);
    if (offer.supplyTier === 'INDEPENDENTLY_VERIFIED' || offer.supplyTier === 'COMMERCIALLY_AVAILABLE') {
      verified += BigInt(offer.availableQuantity);
    }
    const ledger = input.store.aggregateLedger(offer);
    confirmed += ledger.reservedConfirmed;
    reliability[offer.authorizedOperatorRef] = Math.min(
      100,
      (reliability[offer.authorizedOperatorRef] ?? 70) + (offer.verificationEvidence.length > 1 ? 5 : 0),
    );
  }

  const utilization =
    verified > 0n ? Number((confirmed * 10_000n) / verified) / 10_000 : 0;

  const commercialCommitmentCount = countCommercialCommitments(input.store);

  return Object.freeze({
    advertisedCapacityUnits: advertised.toString(),
    verifiedAvailableUnits: verified.toString(),
    confirmedReservationUnits: confirmed.toString(),
    utilizationRatioScaled: utilization,
    reservationFailureCount: input.failureCount,
    providerReliabilityByOperator: Object.freeze(reliability),
    commercialCommitmentCount,
    capturedAt: input.capturedAt,
  });
}

function countCommercialCommitments(store: ProductiveCapacityReservationStore): number {
  return store.listReservations().filter(
    (row) => row.commercialAgreementRef && row.reservationStatus !== 'CANCELLED',
  ).length;
}