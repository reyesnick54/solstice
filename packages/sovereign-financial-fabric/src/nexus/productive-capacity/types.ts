import type {
  CapacitySupplyTier,
  DiscoverySortMode,
  NegotiationMessageKind,
  OfferStatus,
  ReservationStatus,
  ResourceClassification,
} from './taxonomy.ts';
import { PRODUCTIVE_CAPACITY_OFFER_SCHEMA, PRODUCTIVE_CAPACITY_RESERVATION_SCHEMA } from './taxonomy.ts';

export type UtcIso = string;

export type MoneyMinor = {
  /** Integer minor units as decimal string — never floating point. */
  readonly amountMinor: string;
  readonly currency: string;
};

export type PerformanceFingerprint = {
  readonly profileId: string;
  readonly hardwareModel?: string;
  readonly memoryGiB?: number;
  readonly ratedTflops?: string;
  readonly energyDeliveryClass?: string;
  readonly manufacturingProcessId?: string;
  readonly qualityGrade?: string;
};

export type VerificationEvidenceRef = {
  readonly evidenceId: string;
  readonly kind: 'ORACLE_FACT' | 'PROVIDER_ATTESTATION' | 'TELEMETRY' | 'AUDIT';
  readonly vaultRef?: string;
};

export type ProductiveCapacityOfferV1 = {
  readonly schema: typeof PRODUCTIVE_CAPACITY_OFFER_SCHEMA;
  readonly offerId: string;
  readonly offerVersion: number;
  readonly productiveAssetId: string;
  readonly authorizedOperatorRef: string;
  readonly resourceClassification: ResourceClassification;
  readonly serviceDescription: string;
  readonly unitOfCapacity: string;
  readonly supplyTier: CapacitySupplyTier;
  /** Commercially offerable quantity in canonical unit (integer string). */
  readonly availableQuantity: string;
  readonly availabilityWindowStart: UtcIso;
  readonly availabilityWindowEnd: UtcIso;
  readonly serviceLocation?: string;
  readonly deliveryConditions: string;
  readonly performanceRequirements: string;
  readonly performanceFingerprint: PerformanceFingerprint;
  readonly commercialPrice: MoneyMinor;
  readonly quoteExpiresAt: UtcIso;
  readonly verificationEvidence: readonly VerificationEvidenceRef[];
  readonly applicableRestrictions: readonly string[];
  readonly signature: string;
  readonly offerStatus: OfferStatus;
  readonly claimFingerprints: readonly string[];
  readonly telemetryEvidenceIds: readonly string[];
  readonly createdAt: UtcIso;
};

export type ProductiveCapacityReservationV1 = {
  readonly schema: typeof PRODUCTIVE_CAPACITY_RESERVATION_SCHEMA;
  readonly reservationId: string;
  readonly offerRef: string;
  readonly requestingPrincipalRef: string;
  readonly productiveAssetRef: string;
  readonly reservedQuantity: string;
  readonly unit: string;
  readonly reservedServiceWindowStart: UtcIso;
  readonly reservedServiceWindowEnd: UtcIso;
  readonly commercialAgreementRef: string | null;
  readonly providerConfirmationRef: string | null;
  readonly requiredFundingReservationRef: string | null;
  readonly performanceConditions: string;
  readonly reservationExpiresAt: UtcIso;
  readonly reservationStatus: ReservationStatus;
  readonly evidenceRefs: readonly string[];
  readonly proofOfEconomicIntentRef: string | null;
  readonly mandateRef: string | null;
  readonly productiveClaimRefs: readonly string[];
  readonly createdAt: UtcIso;
  readonly updatedAt: UtcIso;
};

export type CapacityDiscoveryQuery = {
  readonly resourceClassification?: ResourceClassification;
  readonly minQuantity?: string;
  readonly windowStart: UtcIso;
  readonly windowEnd: UtcIso;
  readonly serviceQuality?: string;
  readonly maxPriceMinor?: string;
  readonly currency?: string;
  readonly jurisdiction?: string;
  readonly securityQualification?: string;
  readonly providerCredentialRef?: string;
  readonly deliveryRequirements?: string;
  readonly serviceLocation?: string;
  readonly existingCommercialRelationshipRef?: string;
  readonly sortMode?: DiscoverySortMode;
  readonly nowUtc: UtcIso;
};

export type NormalizedOfferComparison = {
  readonly offerId: string;
  readonly comparableUnit: string;
  readonly normalizedQuantity: string;
  readonly fingerprint: PerformanceFingerprint;
  readonly unitPriceMinor: string;
  readonly currency: string;
  readonly reliabilityScore: number;
  readonly earliestStart: UtcIso;
};

export type EconomicCapacityEvaluation = {
  readonly offerId: string;
  readonly verifiedAvailability: boolean;
  readonly commercialCostMinor: string;
  readonly currency: string;
  readonly expectedPerformanceScore: number;
  readonly providerReliability: number;
  readonly deliveryScheduleFit: boolean;
  readonly restrictionFlags: readonly string[];
  readonly contractualRisk: 'LOW' | 'MEDIUM' | 'HIGH';
  readonly evidenceAssurance: 'WEAK' | 'ADEQUATE' | 'STRONG';
  readonly settlementConditionsMet: boolean;
  readonly qualified: boolean;
  readonly reasons: readonly string[];
};

export type GpuCapacityConstraints = {
  readonly hardwareConfiguration: string;
  readonly concurrentWorkloadLimit: number;
  readonly availableGpuHours: string;
  readonly requiredMemoryGiB: number;
  readonly serviceWindowStart: UtcIso;
  readonly serviceWindowEnd: UtcIso;
};

export type EnergyCapacityConstraints = {
  readonly deliveryLocation: string;
  readonly intervalStart: UtcIso;
  readonly intervalEnd: UtcIso;
  readonly powerLimitMw: string;
  readonly energyQuantityMwh: string;
  readonly deliveryConstraints: string;
};

export type ManufacturingCapacityConstraints = {
  readonly machineAvailability: string;
  readonly productionSchedule: string;
  readonly materialRequirements: string;
  readonly unitCapacity: string;
  readonly qualityRequirements: string;
};

export type ResourceSpecificConstraints =
  | { readonly kind: 'GPU'; readonly constraints: GpuCapacityConstraints }
  | { readonly kind: 'ENERGY'; readonly constraints: EnergyCapacityConstraints }
  | { readonly kind: 'MANUFACTURING'; readonly constraints: ManufacturingCapacityConstraints };

export type CommercialAgreementBinding = {
  readonly agreementId: string;
  readonly agreementCommitment: string;
  readonly parties: readonly string[];
  readonly termsDigest: string;
  readonly signedAt: UtcIso;
};

export type NexusNegotiationTurn = {
  readonly turnId: string;
  readonly correlationId: string;
  readonly kind: NegotiationMessageKind;
  readonly offerRef: string;
  readonly principalRef: string;
  readonly counterpartyRef: string;
  readonly termsDigest: string;
  readonly createdAt: UtcIso;
};

export type PrismFundingReservationRef = {
  readonly fundingReservationId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly prismCapsuleRef: string | null;
  readonly separateFromCapacityReservation: true;
};

export type PegClaimOccupancy = {
  readonly claimFingerprint: string;
  readonly productiveAssetId: string;
  readonly occupiedQuantity: string;
  readonly reservationId: string | null;
};

export type CapacityDashboardSnapshot = {
  readonly advertisedCapacityUnits: string;
  readonly verifiedAvailableUnits: string;
  readonly confirmedReservationUnits: string;
  readonly utilizationRatioScaled: number;
  readonly reservationFailureCount: number;
  readonly providerReliabilityByOperator: Readonly<Record<string, number>>;
  readonly commercialCommitmentCount: number;
  readonly capturedAt: UtcIso;
};

export type ProviderConfirmation = {
  readonly confirmationRef: string;
  readonly offerId: string;
  readonly reservedQuantity: string;
  readonly authenticated: boolean;
  readonly providerOperatorRef: string;
  readonly confirmedAt: UtcIso;
};

export type MandatePort = {
  readonly mandateActive: (mandateRef: string, principalRef: string) => boolean;
};

export type ProviderConfirmationPort = {
  requestConfirmation(input: {
    readonly offerId: string;
    readonly quantity: string;
    readonly principalRef: string;
    readonly reservationId: string;
  }): Promise<ProviderConfirmation>;
};

export type ProductiveCapacityTelemetryPort = {
  readonly latestAvailability: (input: {
    readonly productiveAssetId: string;
    readonly windowStart: UtcIso;
    readonly windowEnd: UtcIso;
  }) => Promise<{ readonly reportedQuantity: string; readonly evidenceId: string } | null>;
};

export type PegClaimPort = {
  registerOccupancy(occupancy: PegClaimOccupancy): { readonly ok: true } | { readonly ok: false; readonly code: string };
  releaseOccupancy(claimFingerprint: string): void;
  findDuplicate(assetId: string, fingerprint: string): PegClaimOccupancy | undefined;
};