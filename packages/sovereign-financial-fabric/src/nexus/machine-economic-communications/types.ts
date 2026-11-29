import type { M2M_SCHEMA_VERSION } from './constants.ts';
import type { ProductiveAssetClassification } from './asset-classifications.ts';
import type {
  MachineCommunicationType,
  MachineEconomicMessageType,
  PermittedCommercialOperation,
} from './message-types.ts';
import type { MachineMeasurementUnit } from './units.ts';

export type MachineIdentityRef = {
  readonly machineId: string;
  readonly nexusEconomicIdentityRef: string | null;
  readonly machineEconomyIdentityRef: string | null;
};

export type DeviceCredentialRef = {
  readonly credentialId: string;
  readonly publicKeyHex: string;
  readonly suiteId: string;
  readonly hardwareBacked: boolean;
  readonly attestationRef: string | null;
  readonly expiresAt: string;
  readonly revoked: boolean;
};

export type MachineEconomicCommunicationProfile = {
  readonly schemaVersion: typeof M2M_SCHEMA_VERSION;
  readonly profileId: string;
  readonly machineIdentity: MachineIdentityRef;
  readonly productiveAssetRef: string;
  readonly assetOperatorRef: string;
  readonly controllingPrincipalRef: string;
  readonly deviceCredential: DeviceCredentialRef;
  readonly resourceClassification: ProductiveAssetClassification;
  readonly supportedServiceCapabilities: readonly string[];
  readonly availabilityStatus: 'AVAILABLE' | 'DEGRADED' | 'UNAVAILABLE' | 'MAINTENANCE';
  readonly capacityMeasurementUnits: readonly MachineMeasurementUnit[];
  readonly authorizedCommunicationTypes: readonly MachineCommunicationType[];
  readonly permittedCommercialOperations: readonly PermittedCommercialOperation[];
  readonly jurisdictionCode: string;
  readonly securityQualification: 'SIMULATION_DEVICE' | 'ATTESTED_DEVICE' | 'OPERATOR_MANAGED';
  readonly credentialExpiration: string;
  readonly revocationStatus: 'ACTIVE' | 'REVOKED' | 'SUSPENDED';
  readonly operatorMandateRef: string;
  readonly mandateVersion: string;
  readonly updatedAt: string;
};

export type OperatorCommercialMandate = {
  readonly mandateId: string;
  readonly mandateVersion: string;
  readonly machineId: string;
  readonly permittedServiceCategories: readonly string[];
  readonly permittedCounterparties: readonly string[];
  readonly approvedPricingBoundariesMinor: readonly string[];
  readonly maximumCommercialExposureMinor: string;
  readonly permittedOperatingWindows: readonly { readonly notBefore: string; readonly notAfter: string }[];
  readonly resourceAllocationRestrictions: readonly string[];
  readonly requiresOperatorApproval: readonly MachineEconomicMessageType[];
  readonly issuedBy: string;
  readonly expiresAt: string;
};

export type NormalizedMachineTelemetry = {
  readonly observationId: string;
  readonly measurementType: string;
  readonly measurementUnit: MachineMeasurementUnit;
  readonly measurementIntervalSeconds: number;
  readonly sourceDeviceRef: string;
  readonly observedAt: string;
  readonly calibrationRef: string | null;
  readonly measurementUncertainty: string | null;
  readonly authenticatedSourceRef: string;
  readonly observationStatus: 'PROVISIONAL' | 'VERIFIED' | 'STALE' | 'REJECTED';
  readonly payloadDigest: string;
};

export type MachineEconomicStateSlice = {
  readonly physicalOperatingState: string;
  readonly reportedProductiveCapacity: string | null;
  readonly verifiedProductiveCapacity: string | null;
  readonly commerciallyReservedCapacity: string | null;
  readonly actualDeliveredService: string | null;
  readonly invoicedEconomicActivityRef: string | null;
  readonly settledEconomicActivityRef: string | null;
};

export type MachineEconomicMessageEnvelope = {
  readonly schemaVersion: typeof M2M_SCHEMA_VERSION;
  readonly envelopeId: string;
  readonly messageType: MachineEconomicMessageType;
  readonly profileId: string;
  readonly machineId: string;
  readonly correlationId: string;
  readonly nonce: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly payloadCommitment: string;
  readonly deviceSignature: string;
  readonly communicationPlane: 'ECONOMIC_COMMUNICATION';
  readonly settlementAuthorization: false;
  readonly nativeMintAuthorization: false;
  readonly payload: MachineEconomicMessagePayload;
};

export type MachineEconomicMessagePayload =
  | HeartbeatPayload
  | CapabilityAdvertisementPayload
  | CapacityUpdatePayload
  | AvailabilityUpdatePayload
  | ServiceRequestPayload
  | ServiceQuotePayload
  | ReservationRequestPayload
  | ReservationConfirmationPayload
  | ServiceStartPayload
  | ServiceProgressPayload
  | MeteredUsagePayload
  | ServiceCompletionPayload
  | ServiceExceptionPayload
  | DeliveryAttestationPayload
  | SettlementReceiptReferencePayload;

export type HeartbeatPayload = {
  readonly kind: 'MACHINE_HEARTBEAT';
  readonly livenessState: 'ONLINE' | 'STANDBY' | 'DEGRADED';
};

export type CapabilityAdvertisementPayload = {
  readonly kind: 'MACHINE_CAPABILITY_ADVERTISEMENT';
  readonly capabilities: readonly string[];
  readonly capacityUnits: readonly MachineMeasurementUnit[];
  readonly availabilityWindows: readonly { readonly notBefore: string; readonly notAfter: string }[];
  readonly approvedCommercialTermsRef: string | null;
  readonly expectedDeliveryCharacteristics: readonly string[];
  readonly resourceConstraints: readonly string[];
};

export type CapacityUpdatePayload = {
  readonly kind: 'PRODUCTIVE_CAPACITY_UPDATE';
  readonly unit: MachineMeasurementUnit;
  readonly availableAmountMinor: string;
  readonly reservedAmountMinor: string;
};

export type AvailabilityUpdatePayload = {
  readonly kind: 'RESOURCE_AVAILABILITY_UPDATE';
  readonly availabilityStatus: MachineEconomicCommunicationProfile['availabilityStatus'];
  readonly interruptionReason: string | null;
};

export type ServiceRequestPayload = {
  readonly kind: 'SERVICE_REQUEST';
  readonly requesterRef: string;
  readonly requestedUnit: MachineMeasurementUnit;
  readonly requestedAmountMinor: string;
  readonly serviceCategory: string;
};

export type ServiceQuotePayload = {
  readonly kind: 'SERVICE_QUOTE';
  readonly quoteId: string;
  readonly unit: MachineMeasurementUnit;
  readonly quotedAmountMinor: string;
  readonly priceMinor: string;
  readonly currencyCode: string;
  readonly validUntil: string;
};

export type ReservationRequestPayload = {
  readonly kind: 'CAPACITY_RESERVATION_REQUEST';
  readonly reservationWorkflowRef: string;
  readonly unit: MachineMeasurementUnit;
  readonly amountMinor: string;
  readonly windowNotBefore: string;
  readonly windowNotAfter: string;
};

export type ReservationConfirmationPayload = {
  readonly kind: 'CAPACITY_RESERVATION_CONFIRMATION';
  readonly reservationWorkflowRef: string;
  readonly reservationId: string;
  readonly confirmedAmountMinor: string;
};

export type ServiceStartPayload = {
  readonly kind: 'SERVICE_START_CONFIRMATION';
  readonly serviceSessionRef: string;
  readonly startedAt: string;
};

export type ServiceProgressPayload = {
  readonly kind: 'SERVICE_PROGRESS_REPORT';
  readonly serviceSessionRef: string;
  readonly progressPercentMinor: string;
};

export type MeteredUsagePayload = {
  readonly kind: 'METERED_USAGE_REPORT';
  readonly serviceSessionRef: string;
  readonly unit: MachineMeasurementUnit;
  readonly usageAmountMinor: string;
  readonly intervalNotBefore: string;
  readonly intervalNotAfter: string;
};

export type ServiceCompletionPayload = {
  readonly kind: 'SERVICE_COMPLETION_REPORT';
  readonly serviceSessionRef: string;
  readonly deliveredUnit: MachineMeasurementUnit;
  readonly deliveredAmountMinor: string;
  readonly completionWorkflowRef: string;
};

export type ServiceExceptionPayload = {
  readonly kind: 'SERVICE_EXCEPTION';
  readonly serviceSessionRef: string | null;
  readonly exceptionCode: string;
  readonly description: string;
};

export type DeliveryAttestationPayload = {
  readonly kind: 'DELIVERY_ATTESTATION';
  readonly deliveryVerificationWorkflowRef: string;
  readonly attestedUnit: MachineMeasurementUnit;
  readonly attestedAmountMinor: string;
  readonly attestationNote: string;
};

export type SettlementReceiptReferencePayload = {
  readonly kind: 'SETTLEMENT_RECEIPT_REFERENCE';
  readonly settlementCapsuleRef: string | null;
  readonly prismReceiptRef: string | null;
  readonly evidenceOnly: true;
};

export type PegIntegrationRef = {
  readonly pegNodeRef: string;
  readonly productiveAssetRef: string;
  readonly observationDigest: string;
};

export type EafObservationInput = {
  readonly fabricObservationRef: string;
  readonly sourceDeviceRef: string;
  readonly normalizedTelemetryId: string;
  readonly mayMint: false;
};

export type FutureWorkflowRefs = {
  readonly capacityReservationWorkflowRef: string | null;
  readonly deliveryVerificationWorkflowRef: string | null;
};