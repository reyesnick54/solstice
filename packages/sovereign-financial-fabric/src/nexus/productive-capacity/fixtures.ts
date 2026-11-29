import type { ProductiveCapacityOfferV1 } from './types.ts';
import { signOfferPayload } from './reservation-engine.ts';

export const FIXTURE_NOW = '2026-11-29T10:00:00.000Z' as const;
export const FIXTURE_SECRET = 'sff3-046-simulation-signing-secret' as const;

export function fixtureGpuOffer(input: {
  readonly offerId: string;
  readonly operatorRef: string;
  readonly quantity: string;
  readonly gpuModel: string;
  readonly priceMinor: string;
  readonly windowStart: string;
  readonly windowEnd: string;
  readonly claimFingerprint?: string;
}): ProductiveCapacityOfferV1 {
  const base: ProductiveCapacityOfferV1 = Object.freeze({
    schema: 'sunrey.sff3.productive-capacity-offer.v1',
    offerId: input.offerId,
    offerVersion: 1,
    productiveAssetId: `asset:${input.offerId}`,
    authorizedOperatorRef: input.operatorRef,
    resourceClassification: 'COMPUTE_GPU',
    serviceDescription: `${input.gpuModel} inference cluster`,
    unitOfCapacity: 'gpu_hour',
    supplyTier: 'INDEPENDENTLY_VERIFIED',
    availableQuantity: input.quantity,
    availabilityWindowStart: input.windowStart,
    availabilityWindowEnd: input.windowEnd,
    serviceLocation: 'us-west-2',
    deliveryConditions: 'Dedicated tenant isolation',
    performanceRequirements: 'SOC2 qualified',
    performanceFingerprint: Object.freeze({
      profileId: `profile:${input.gpuModel}`,
      hardwareModel: input.gpuModel,
      memoryGiB: 80,
    }),
    commercialPrice: Object.freeze({ amountMinor: input.priceMinor, currency: 'USD' }),
    quoteExpiresAt: '2026-12-31T00:00:00.000Z',
    verificationEvidence: Object.freeze([
      { evidenceId: `ev_${input.offerId}`, kind: 'PROVIDER_ATTESTATION' as const },
      { evidenceId: `ev_audit_${input.offerId}`, kind: 'AUDIT' as const },
    ]),
    applicableRestrictions: Object.freeze([]),
    signature: '',
    offerStatus: 'ACTIVE',
    claimFingerprints: Object.freeze([input.claimFingerprint ?? `claim:${input.offerId}`]),
    telemetryEvidenceIds: Object.freeze([]),
    createdAt: FIXTURE_NOW,
  });
  return Object.freeze({ ...base, signature: signOfferPayload(FIXTURE_SECRET, base) });
}