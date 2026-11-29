import type {
  VDEL_PROTOCOL_VERSION,
  VDEL_SCHEMA_VERSION,
} from './constants.ts';
import type {
  AttestationVerificationStatus,
  DeliveryAssuranceClassification,
  DeliveryEvidenceSourceKind,
  PaymentReleaseMode,
} from './taxonomy.ts';

export type ContractualPricingRule = {
  readonly mode: 'PER_UNIT_MINOR' | 'FIXED_MINOR' | 'MILESTONE_SCHEDULE';
  /** Integer minor units per measurement unit when mode is PER_UNIT_MINOR. */
  readonly unitPriceMinor: string | null;
  readonly fixedAmountMinor: string | null;
  readonly currency: string;
  readonly milestoneSchedule: readonly { readonly milestoneId: string; readonly quantityThreshold: string; readonly amountMinor: string }[];
};

export type PerformanceRequirement = {
  readonly metricId: string;
  readonly minimumValue: string | null;
  readonly maximumValue: string | null;
  readonly unit: string;
};

export type PartialFulfillmentTerms = {
  readonly partialAllowed: boolean;
  readonly minimumBillableQuantity: string;
  readonly roundingMode: 'FLOOR' | 'CEIL' | 'EXACT';
};

export type PaymentCondition = {
  readonly releaseMode: PaymentReleaseMode;
  readonly requiresVerifiedDelivery: boolean;
  readonly requiresCustomerMandate: boolean;
  readonly requiresFinancialReservation: boolean;
  readonly requiresInstitutionalApproval: boolean;
  readonly aggregateBudgetCapMinor: string | null;
};

export type DisputeCondition = {
  readonly escalationWindowHours: number;
  readonly independentReviewRequired: boolean;
  readonly blocksPaymentRelease: boolean;
};

export type ContractualDeliverySpecification = {
  readonly schemaVersion: typeof VDEL_SCHEMA_VERSION;
  readonly specificationId: string;
  readonly specificationCommitmentId: string;
  readonly agreementRef: string;
  readonly responsibleProviderRef: string;
  readonly authorizedCustomerRef: string;
  readonly productiveAssetRef: string;
  readonly requiredServiceId: string;
  /** Rational quantity as decimal string (e.g. GPU-hours). */
  readonly contractedResourceQuantity: string;
  readonly measurementUnit: string;
  readonly performanceRequirements: readonly PerformanceRequirement[];
  readonly deliveryWindowStart: string;
  readonly deliveryWindowEnd: string;
  readonly requiredEvidenceSources: readonly DeliveryEvidenceSourceKind[];
  readonly evidenceAssuranceThreshold: DeliveryAssuranceClassification;
  readonly acceptanceCriteria: string;
  readonly partialFulfillment: PartialFulfillmentTerms;
  readonly paymentConditions: PaymentCondition;
  readonly disputeConditions: DisputeCondition;
  readonly applicablePolicyRef: string;
  readonly applicablePolicyCommitment: string;
  readonly createdAt: string;
};

export type DeliveryAttestation = {
  readonly schemaVersion: typeof VDEL_SCHEMA_VERSION;
  readonly attestationId: string;
  readonly agreementRef: string;
  readonly capacityReservationRef: string;
  readonly productiveAssetIdentity: string;
  readonly evidenceSource: DeliveryEvidenceSourceKind;
  readonly reportedDeliveryQuantity: string;
  readonly measurementUnit: string;
  readonly measurementPeriodStart: string;
  readonly measurementPeriodEnd: string;
  readonly reportedPerformance: readonly PerformanceRequirement[];
  readonly measurementUncertainty: string;
  readonly supportingEvidenceRefs: readonly string[];
  readonly attestationTimestamp: string;
  readonly signerIdentityRef: string;
  readonly signatureHex: string;
  readonly verificationStatus: AttestationVerificationStatus;
};

export type DeliveryEvidencePolicy = {
  readonly policyId: string;
  readonly policyCommitmentId: string;
  readonly requiredEvidenceSources: readonly DeliveryEvidenceSourceKind[];
  /** Minimum count of sources from distinct trust parties (not same untrusted controller). */
  readonly requiredIndependentSourceParties: number;
  readonly minimumEvidenceFreshnessSeconds: number;
  readonly permittedMeasurementToleranceRatio: string;
  readonly requiredSignatureKinds: readonly DeliveryEvidenceSourceKind[];
  readonly conflictResolutionRule: 'INDEPENDENT_WINS' | 'DISPUTE_ON_CONFLICT' | 'INSTITUTION_ARBITER';
  readonly partialDeliveryRule: 'PRO_RATA' | 'THRESHOLD_ONLY' | 'NONE';
  readonly manualReviewConditions: readonly string[];
};

export type VerifiedDeliveryObservation = {
  readonly observationId: string;
  readonly attestationId: string;
  readonly assuranceClassification: DeliveryAssuranceClassification;
  readonly authorizedQuantity: string;
  readonly measurementPeriodStart: string;
  readonly measurementPeriodEnd: string;
};

export type VerifiedDeliveryCommitment = {
  readonly schemaVersion: typeof VDEL_SCHEMA_VERSION;
  readonly commitmentId: string;
  readonly specificationRef: string;
  readonly specificationCommitmentId: string;
  readonly capacityReservationRef: string;
  readonly verifiedObservations: readonly VerifiedDeliveryObservation[];
  readonly assuranceClassification: DeliveryAssuranceClassification;
  readonly verificationPolicyRef: string;
  readonly verificationTimestamp: string;
  readonly authorizedQuantity: string;
  readonly evidenceCommitmentId: string;
};

export type PaymentReleasePredicateInput = {
  readonly verifiedDeliveryQuantity: string;
  readonly verifiedServiceComplete: boolean;
  readonly milestoneAccepted: boolean;
  readonly performanceThresholdMet: boolean;
  readonly institutionalApprovalsPresent: boolean;
  readonly financialReservationValid: boolean;
  readonly customerMandateValid: boolean;
  readonly complianceCleared: boolean;
  readonly disputeStatus: 'NONE' | 'OPEN' | 'RESOLVED';
};

export type PaymentReleasePredicateResult = {
  readonly eligible: boolean;
  readonly eligibleAmountMinor: string;
  readonly reasons: readonly string[];
  readonly predicateId: string;
};

export type AgreementDeliveryAccounting = {
  readonly agreementRef: string;
  readonly measurementUnit: string;
  readonly contractedQuantity: string;
  readonly reservedQuantity: string;
  readonly reportedQuantity: string;
  readonly verifiedDeliveredQuantity: string;
  readonly previouslyCompensatedQuantity: string;
  readonly remainingEligibleQuantity: string;
  readonly pendingPaymentAmountMinor: string;
  readonly settledPaymentAmountMinor: string;
  readonly disputedAmountMinor: string;
  readonly compensatedIntervals: readonly { readonly start: string; readonly end: string; readonly quantity: string }[];
  readonly updatedAt: string;
};

export type EconomicPerformanceCertificate = {
  readonly schemaVersion: typeof VDEL_SCHEMA_VERSION;
  readonly certificateId: string;
  readonly protocolVersion: typeof VDEL_PROTOCOL_VERSION;
  readonly commercialAgreementRef: string;
  readonly capacityReservationRef: string;
  readonly verifiedDeliveryCommitmentId: string;
  readonly verificationPolicyRef: string;
  readonly assuranceClassification: DeliveryAssuranceClassification;
  readonly verifiedServiceQuantity: string;
  readonly measurementUnit: string;
  readonly financialSettlementEvidenceRef: string | null;
  readonly performanceVerifiedAt: string;
  readonly isNotFinancialSettlement: true;
  readonly mayNotIssueNativeToken: true;
};

export type VdelSigningCredential = {
  readonly principalRef: string;
  readonly secretUtf8: string;
  readonly credentialId: string;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
};

export type VdelDisclosureProfile = 'FULL' | 'QUANTITY_ONLY' | 'ASSURANCE_ONLY' | 'COMMITMENT_DIGEST';