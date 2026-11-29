import { vdelObjectCommitment } from './crypto.ts';
import type {
  ContractualDeliverySpecification,
  DeliveryAttestation,
  VerifiedDeliveryCommitment,
  VerifiedDeliveryObservation,
} from './types.ts';
import { VDEL_SCHEMA_VERSION } from './constants.ts';
import type { DeliveryAssuranceClassification } from './taxonomy.ts';

function specificationCommitmentMaterial(
  input: Omit<ContractualDeliverySpecification, 'schemaVersion' | 'specificationCommitmentId'>,
): Record<string, unknown> {
  return {
    specificationId: input.specificationId,
    agreementRef: input.agreementRef,
    responsibleProviderRef: input.responsibleProviderRef,
    authorizedCustomerRef: input.authorizedCustomerRef,
    productiveAssetRef: input.productiveAssetRef,
    requiredServiceId: input.requiredServiceId,
    contractedResourceQuantity: input.contractedResourceQuantity,
    measurementUnit: input.measurementUnit,
    deliveryWindowStart: input.deliveryWindowStart,
    deliveryWindowEnd: input.deliveryWindowEnd,
    requiredEvidenceSources: [...input.requiredEvidenceSources].sort(),
    evidenceAssuranceThreshold: input.evidenceAssuranceThreshold,
    acceptanceCriteria: input.acceptanceCriteria,
    applicablePolicyCommitment: input.applicablePolicyCommitment,
    paymentReleaseMode: input.paymentConditions.releaseMode,
    aggregateBudgetCapMinor: input.paymentConditions.aggregateBudgetCapMinor,
    partialAllowed: input.partialFulfillment.partialAllowed,
    escalationWindowHours: String(input.disputeConditions.escalationWindowHours),
    createdAt: input.createdAt,
  };
}

export function buildContractualDeliverySpecification(
  input: Omit<ContractualDeliverySpecification, 'schemaVersion' | 'specificationCommitmentId'>,
): ContractualDeliverySpecification {
  const body = { ...input, schemaVersion: VDEL_SCHEMA_VERSION };
  const specificationCommitmentId = vdelObjectCommitment(specificationCommitmentMaterial(input));
  return Object.freeze({
    ...body,
    specificationCommitmentId,
  });
}

export function buildVerifiedDeliveryCommitment(input: {
  readonly commitmentId: string;
  readonly specification: ContractualDeliverySpecification;
  readonly capacityReservationRef: string;
  readonly verifiedObservations: readonly VerifiedDeliveryObservation[];
  readonly assuranceClassification: DeliveryAssuranceClassification;
  readonly verificationPolicyRef: string;
  readonly verificationTimestamp: string;
  readonly authorizedQuantity: string;
  readonly attestationCommitments: readonly string[];
}): VerifiedDeliveryCommitment {
  const evidenceCommitmentId = vdelObjectCommitment({
    kind: 'VERIFIED_DELIVERY_EVIDENCE',
    specificationCommitmentId: input.specification.specificationCommitmentId,
    observations: input.verifiedObservations,
    attestationCommitments: [...input.attestationCommitments].sort(),
  });
  return Object.freeze({
    schemaVersion: VDEL_SCHEMA_VERSION,
    commitmentId: input.commitmentId,
    specificationRef: input.specification.specificationId,
    specificationCommitmentId: input.specification.specificationCommitmentId,
    capacityReservationRef: input.capacityReservationRef,
    verifiedObservations: Object.freeze([...input.verifiedObservations]),
    assuranceClassification: input.assuranceClassification,
    verificationPolicyRef: input.verificationPolicyRef,
    verificationTimestamp: input.verificationTimestamp,
    authorizedQuantity: input.authorizedQuantity,
    evidenceCommitmentId,
  });
}

export function attestationBodyCommitment(attestation: DeliveryAttestation): string {
  return vdelObjectCommitment({
    attestationId: attestation.attestationId,
    agreementRef: attestation.agreementRef,
    quantity: attestation.reportedDeliveryQuantity,
    periodStart: attestation.measurementPeriodStart,
    periodEnd: attestation.measurementPeriodEnd,
    source: attestation.evidenceSource,
    asset: attestation.productiveAssetIdentity,
  });
}