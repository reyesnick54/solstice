import type { EmpDecryptedPayload, NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';
import type { RelayEnvelope } from '../relay-fabric/envelope.ts';
import type { EcfEvaluationLayer, EcfSecurityClassification } from './constants.ts';

export type EcfCredentialVerificationStatus =
  | 'UNVERIFIED'
  | 'VERIFIED'
  | 'REVOKED'
  | 'EXPIRED'
  | 'DEVICE_UNAUTHORIZED';

export type EcfEconomicPayloadVerificationStatus =
  | 'NOT_APPLICABLE'
  | 'PENDING'
  | 'INTEGRITY_OK'
  | 'INTEGRITY_FAIL'
  | 'TERMS_MISMATCH'
  | 'PEI_BOUND';

export type EcfRiskClassification = 'LOW' | 'ELEVATED' | 'HIGH' | 'BLOCKED';

export type EcfRequiredVerification = 'NONE' | 'IDENTITY' | 'COUNTERPARTY' | 'MANDATE' | 'KERNEL' | 'HUMAN';

export type EcfRequiredUserAction =
  | 'NONE'
  | 'REVIEW_PAYMENT'
  | 'CONFIRM_COUNTERPARTY'
  | 'REPORT_ABUSE'
  | 'REVOKE_CREDENTIAL'
  | 'CONTACT_INSTITUTION';

export type EconomicCommunicationSecurityDecision = {
  readonly decisionId: string;
  readonly messageRef: string;
  readonly senderIdentityRef: string;
  readonly recipientIdentityRef: string;
  readonly messageClassification: string;
  readonly credentialVerificationStatus: EcfCredentialVerificationStatus;
  readonly economicPayloadVerificationStatus: EcfEconomicPayloadVerificationStatus;
  readonly applicableMandateRef: string | null;
  readonly riskClassification: EcfRiskClassification;
  readonly requiredVerification: EcfRequiredVerification;
  readonly requiredUserAction: EcfRequiredUserAction;
  readonly policyRef: string;
  readonly decisionReasonCodes: readonly string[];
  readonly securityClassification: EcfSecurityClassification;
  readonly layersEvaluated: readonly EcfEvaluationLayer[];
  readonly expiresAt: string;
  readonly evaluatedAt: string;
  readonly trustScoreNote: 'TRUST_SCORE_NON_AUTHORITATIVE';
};

export type EcfIdentityContext = {
  readonly senderCredentialVerified: boolean;
  readonly senderCredentialRevoked: boolean;
  readonly senderDeviceEnrolled: boolean;
  readonly recipientBindingValid: boolean;
  readonly institutionalClassification: string | null;
};

export type EcfCommunicationRestrictions = {
  readonly blockedParticipants: ReadonlySet<string>;
  readonly restrictedCounterparties: ReadonlySet<string>;
  readonly institutionOnly: boolean;
  readonly approvedMerchants: ReadonlySet<string> | null;
  readonly agentCapabilityRestricted: boolean;
  readonly machineCommunicationRestricted: boolean;
  readonly policyRef: string;
};

export type EcfAuthorizedContractRef = {
  readonly contractRef: string;
  readonly counterpartyRef: string;
  readonly beneficiaryRef: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly invoiceRefs: ReadonlySet<string>;
  readonly mandateRef: string | null;
  readonly expiresAt: string;
};

export type EcfEvaluationInput = {
  readonly nowUtc: string;
  readonly policyRef: string;
  readonly relayEnvelope: RelayEnvelope | null;
  readonly relayParticipantSecret: string | null;
  readonly relayOperatorQualified: boolean;
  readonly economicEnvelope: NexusEconomicMessageEnvelope | null;
  readonly decryptedPayload: EmpDecryptedPayload | null;
  readonly identity: EcfIdentityContext;
  readonly restrictions: EcfCommunicationRestrictions;
  readonly consumedNonces: ReadonlySet<string>;
  readonly seenInvoiceRefs: ReadonlySet<string>;
  readonly authorizedContracts: readonly EcfAuthorizedContractRef[];
  readonly mandateRef: string | null;
  readonly mandateActive: boolean;
  readonly naturalLanguageForHelios: string | null;
  readonly agentMandateRef: string | null;
  readonly agentMandateOwnerRef: string | null;
  readonly attachmentSha256: string | null;
  readonly attachmentAllowed: boolean;
  readonly settlementClaimed: boolean;
  readonly settlementEvidenceRef: string | null;
  readonly historyDisclosureRequested: boolean;
  readonly historyDisclosureAuthorized: boolean;
  readonly communicationPermissionGranted: boolean;
};

export type EcfLayerResult =
  | { readonly ok: true; readonly layer: EcfEvaluationLayer; readonly reasonCodes: readonly string[]; readonly suspicious?: boolean }
  | { readonly ok: false; readonly layer: EcfEvaluationLayer; readonly reasonCodes: readonly string[]; readonly suspicious?: boolean };

export type EcfEvidenceSealer = {
  seal(kind: string, payload: unknown): { readonly evidenceId: string };
};

export type EcfKernelPort = {
  readonly requiresKernelForMessage: (messageType: string) => boolean;
};

export type EcfRiskEnginePort = {
  assess(input: {
    readonly messageType: string;
    readonly amountMinor: string | null;
    readonly counterpartyRef: string;
  }): { readonly classification: EcfRiskClassification; readonly reasonCode: string };
};