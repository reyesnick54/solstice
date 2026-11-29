import type { EmpMessageClassification, EmpMessageLifecycleState } from './constants.ts';
import type { EconomicMessageType } from './message-type-registry.ts';

/** Relay-visible routing metadata — sensitive fields stay inside encrypted payload. */
export type NexusEmpRoutingMetadata = {
  readonly messageId: string;
  readonly conversationId: string;
  readonly messageType: EconomicMessageType;
  readonly senderIdentityRef: string;
  readonly recipientScopeRef: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly correlationId: string;
  readonly payloadCommitmentId: string;
  readonly lifecycleState: EmpMessageLifecycleState;
};

export type NexusEmpEncryptedEnvelope = {
  readonly ciphertextRef: string;
  readonly contentEncoding: 'AES-GCM-SIMULATION' | 'OPAQUE_REF';
  readonly sealedAt: string;
};

/**
 * Versioned Nexus Economic Message — SFF3-039 canonical envelope.
 */
export type NexusEconomicMessageEnvelope = {
  readonly schemaVersion: string;
  readonly protocolVersion: string;
  readonly messageId: string;
  readonly conversationId: string;
  readonly messageType: EconomicMessageType;
  readonly senderIdentityRef: string;
  readonly recipientScopeRef: string;
  readonly controllingPrincipalRef: string | null;
  readonly encryptedPayload: NexusEmpEncryptedEnvelope;
  readonly payloadCommitmentId: string;
  readonly economicObjectRef: string | null;
  readonly authorizationRef: string | null;
  readonly policyRef: string | null;
  readonly correlationId: string;
  readonly previousMessageRef: string | null;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly nonce: string;
  readonly signatureBindingDigest: string | null;
  readonly lifecycleState: EmpMessageLifecycleState;
  readonly classification: EmpMessageClassification;
  readonly settlementCapsuleRef: string | null;
  readonly atlasSettlementCertificateRef: string | null;
};

export type EmpProtocolMoneyAmount = {
  readonly kind: 'MONEY_MINOR_UNITS';
  readonly currency: string;
  readonly minorUnits: string;
};

export type EmpPaymentRequestPayload = {
  readonly payloadSchema: 'sunrey.sff3.emp.payment-request.v1';
  readonly requestingPartyRef: string;
  readonly amount: EmpProtocolMoneyAmount;
  readonly permittedDestinationRef: string;
  readonly invoiceRef: string | null;
  readonly paymentPurpose: string;
  readonly supportingEvidenceRefs: readonly string[];
  readonly expiresAt: string;
};

export type EmpTextMessagePayload = {
  readonly payloadSchema: 'sunrey.sff3.emp.text-message.v1';
  readonly bodyUtf8: string;
  readonly attachmentRefs: readonly string[];
};

export type EmpContractTermsCommitment = {
  readonly termsCommitmentId: string;
  readonly summaryLabel: string;
};

export type EmpContractNegotiationPayload = {
  readonly payloadSchema: 'sunrey.sff3.emp.contract-negotiation.v1';
  readonly threadId: string;
  readonly priorOfferMessageRef: string | null;
  readonly acceptedTermsCommitment: EmpContractTermsCommitment | null;
  readonly offeredTermsCommitment: EmpContractTermsCommitment;
  readonly expiresAt: string;
};

export type EmpProductiveCapacityPayload = {
  readonly payloadSchema: 'sunrey.sff3.emp.productive-capacity.v1';
  readonly productiveAssetId: string;
  readonly resourceClassification: string;
  readonly availableCapacity: string;
  readonly unitOfMeasurement: string;
  readonly availabilityWindowStart: string;
  readonly availabilityWindowEnd: string;
  readonly serviceConditions: string;
  readonly price: EmpProtocolMoneyAmount | null;
  readonly deliveryEvidenceRequirementRefs: readonly string[];
};

export type EmpDataPermissionPayload = {
  readonly payloadSchema: 'sunrey.sff3.emp.data-permission.v1';
  readonly hinSubjectRef: string;
  readonly purposeCode: string;
  readonly requestedDatasetRefs: readonly string[];
  readonly vaultPolicyRef: string;
  readonly computeToData: boolean;
};

export type EmpSettlementCertificatePayload = {
  readonly payloadSchema: 'sunrey.sff3.emp.settlement-certificate.v1';
  readonly atlasCertificateRef: string;
  readonly certificateDigest: string;
  readonly capsuleCommitmentId: string | null;
  readonly verificationInterfaceRef: string;
};

export type EmpSettlementCapsuleReferencePayload = {
  readonly payloadSchema: 'sunrey.sff3.emp.settlement-capsule-ref.v1';
  readonly capsuleCommitmentId: string;
  readonly presentationOnly: true;
};

export type EmpReservedPayload = {
  readonly payloadSchema: string;
  readonly reserved: true;
  readonly note: string;
};

export type EmpDecryptedPayload =
  | EmpTextMessagePayload
  | EmpPaymentRequestPayload
  | EmpContractNegotiationPayload
  | EmpProductiveCapacityPayload
  | EmpDataPermissionPayload
  | EmpSettlementCertificatePayload
  | EmpSettlementCapsuleReferencePayload
  | EmpReservedPayload;

export type EmpValidationContext = {
  readonly nowUtc: string;
  readonly senderAuthenticated: boolean;
  readonly recipientScopeValid: boolean;
  readonly consumedNonces: ReadonlySet<string>;
  readonly communicationPermissionGranted: boolean;
};

export type EmpValidationResult =
  | { readonly ok: true; readonly envelope: NexusEconomicMessageEnvelope }
  | { readonly ok: false; readonly code: string; readonly message: string };

export type EmpActionIntentTranslationRequest = {
  readonly envelope: NexusEconomicMessageEnvelope;
  readonly decryptedPayload: EmpDecryptedPayload;
  readonly explicitUserAuthorizationRef: string | null;
};

export type EmpActionIntentTranslationResult =
  | { readonly ok: true; readonly candidateActionType: string; readonly idempotencyKey: string; readonly purposeCode: string; readonly actorId: string; readonly isCandidateOnly: true }
  | { readonly ok: false; readonly code: string; readonly message: string };