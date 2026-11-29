import type { EconomicPerformanceCertificate, VdelDisclosureProfile, VerifiedDeliveryCommitment } from './types.ts';

export type DisclosedDeliveryEvidence = {
  readonly profile: VdelDisclosureProfile;
  readonly commitmentDigest: string | null;
  readonly assuranceClassification: string | null;
  readonly authorizedQuantity: string | null;
  readonly measurementUnit: string | null;
  readonly performanceCertificateId: string | null;
};

export function discloseCommercialPerformance(input: {
  readonly profile: VdelDisclosureProfile;
  readonly commitment: VerifiedDeliveryCommitment;
  readonly certificate: EconomicPerformanceCertificate | null;
  readonly measurementUnit: string;
}): DisclosedDeliveryEvidence {
  switch (input.profile) {
    case 'COMMITMENT_DIGEST':
      return Object.freeze({
        profile: input.profile,
        commitmentDigest: input.commitment.evidenceCommitmentId,
        assuranceClassification: null,
        authorizedQuantity: null,
        measurementUnit: null,
        performanceCertificateId: null,
      });
    case 'ASSURANCE_ONLY':
      return Object.freeze({
        profile: input.profile,
        commitmentDigest: input.commitment.evidenceCommitmentId,
        assuranceClassification: input.commitment.assuranceClassification,
        authorizedQuantity: null,
        measurementUnit: null,
        performanceCertificateId: input.certificate?.certificateId ?? null,
      });
    case 'QUANTITY_ONLY':
      return Object.freeze({
        profile: input.profile,
        commitmentDigest: input.commitment.evidenceCommitmentId,
        assuranceClassification: input.commitment.assuranceClassification,
        authorizedQuantity: input.commitment.authorizedQuantity,
        measurementUnit: input.measurementUnit,
        performanceCertificateId: input.certificate?.certificateId ?? null,
      });
    case 'FULL':
    default:
      return Object.freeze({
        profile: 'FULL',
        commitmentDigest: input.commitment.evidenceCommitmentId,
        assuranceClassification: input.commitment.assuranceClassification,
        authorizedQuantity: input.commitment.authorizedQuantity,
        measurementUnit: input.measurementUnit,
        performanceCertificateId: input.certificate?.certificateId ?? null,
      });
  }
}