import type { PCD_SCHEMA_VERSION } from './constants.ts';
import type {
  AgreementLifecycleStatus,
  InvoiceLifecycleStatus,
  MilestonePaymentKind,
  PcdDisclosureProfile,
} from './constants.ts';

export type MinorMoneyAmount = {
  readonly currency: string;
  readonly amountMinor: string;
};

export type InvoiceLineItem = {
  readonly lineId: string;
  readonly description: string;
  readonly quantity: string;
  readonly unitPriceMinor: string;
  readonly lineSubtotalMinor: string;
};

export type InvoiceTaxLine = {
  readonly taxCode: string;
  readonly description: string;
  readonly amountMinor: string;
};

export type InvoiceDiscountLine = {
  readonly discountCode: string;
  readonly description: string;
  readonly amountMinor: string;
};

export type DocumentAttachmentCommitment = {
  readonly attachmentId: string;
  readonly ciphertextRef: string;
  readonly commitmentId: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
};

export type SignedEconomicInvoice = {
  readonly schemaVersion: typeof PCD_SCHEMA_VERSION;
  readonly protocolVersion: string;
  readonly invoiceId: string;
  readonly issuerLegalEntityRef: string;
  readonly customerIdentityRef: string;
  readonly contractReference: string;
  readonly invoiceNumber: string;
  readonly issueDate: string;
  readonly dueDate: string;
  readonly currency: string;
  readonly lineItems: readonly InvoiceLineItem[];
  readonly subtotalMinor: string;
  readonly taxes: readonly InvoiceTaxLine[];
  readonly discounts: readonly InvoiceDiscountLine[];
  readonly totalPayableMinor: string;
  readonly verifiedPaymentDestinationRef: string;
  readonly paymentTerms: string;
  readonly deliveryEvidenceRequirementRefs: readonly string[];
  readonly supportingDocumentationRefs: readonly string[];
  readonly attachmentCommitments: readonly DocumentAttachmentCommitment[];
  readonly invoiceCommitmentId: string;
  readonly signatureAlgorithm: string;
  readonly digitalSignatureHex: string;
  readonly lifecycleStatus: InvoiceLifecycleStatus;
  readonly supersededByInvoiceId: string | null;
  readonly economicMessageRef: string | null;
  readonly accountingMetadataRef: string | null;
  readonly taxMetadataRef: string | null;
  readonly isNotExecutionAuthority: true;
  readonly isNotLegalEnforceabilityClaim: true;
};

export type AgreementParty = {
  readonly partyRef: string;
  readonly role: 'BUYER' | 'SELLER' | 'BROKER' | 'GUARANTOR';
};

export type AuthorizedRepresentative = {
  readonly representativeRef: string;
  readonly partyRef: string;
  readonly mandateRef: string;
  readonly mandateVersion: string;
};

export type ProgrammableCommercialAgreement = {
  readonly schemaVersion: typeof PCD_SCHEMA_VERSION;
  readonly protocolVersion: string;
  readonly agreementId: string;
  readonly agreementVersion: string;
  readonly parentAgreementVersionId: string | null;
  readonly counterofferOfVersionId: string | null;
  readonly participatingParties: readonly AgreementParty[];
  readonly authorizedRepresentatives: readonly AuthorizedRepresentative[];
  readonly commercialSubject: string;
  readonly deliverables: readonly string[];
  readonly pricingTermsUtf8: string;
  readonly paymentScheduleRef: string;
  readonly performanceConditions: readonly string[];
  readonly deliveryVerificationRequirementRefs: readonly string[];
  readonly acceptanceCriteria: readonly string[];
  readonly cancellationTerms: string;
  readonly disputeProcess: string;
  readonly applicableJurisdiction: string;
  readonly requiredApprovalRefs: readonly string[];
  readonly effectiveDate: string;
  readonly expirationDate: string;
  readonly signedTermsCommitmentId: string;
  readonly signatureAlgorithm: string;
  readonly digitalSignatureHex: string;
  readonly lifecycleStatus: AgreementLifecycleStatus;
  readonly attachmentCommitments: readonly DocumentAttachmentCommitment[];
  readonly isNotExecutionAuthority: true;
  readonly isNotLegalEnforceabilityClaim: true;
};

export type AgreementAcceptanceRecord = {
  readonly acceptanceId: string;
  readonly agreementId: string;
  readonly agreementVersion: string;
  readonly signedTermsCommitmentId: string;
  readonly acceptingRepresentativeRef: string;
  readonly acceptingPartyRef: string;
  readonly mandateRef: string;
  readonly mandateVersion: string;
  readonly humanApprovalRefs: readonly string[];
  readonly audienceRestrictionRefs: readonly string[];
  readonly acceptedAt: string;
  readonly expiresAt: string;
  readonly signatureAlgorithm: string;
  readonly digitalSignatureHex: string;
  readonly authorizesPayment: false;
};

export type MilestonePaymentSpec = {
  readonly milestoneId: string;
  readonly kind: MilestonePaymentKind;
  readonly amountMinor: string;
  readonly currency: string;
  readonly dueDate: string | null;
  readonly deliveryEvidenceRequirementRefs: readonly string[];
  readonly acceptanceCriteriaRefs: readonly string[];
  readonly eligibleAfterFulfillmentFractionBps: string | null;
};

export type PaymentSchedule = {
  readonly scheduleId: string;
  readonly agreementId: string;
  readonly agreementVersion: string;
  readonly milestones: readonly MilestonePaymentSpec[];
  readonly scheduleCommitmentId: string;
};

export type SignedPaymentRequest = {
  readonly schemaVersion: typeof PCD_SCHEMA_VERSION;
  readonly protocolVersion: string;
  readonly requestId: string;
  readonly requestingParticipantRef: string;
  readonly intendedPayerRef: string;
  readonly invoiceRef: string | null;
  readonly agreementRef: string | null;
  readonly amountMinor: string;
  readonly currency: string;
  readonly verifiedBeneficiaryRef: string;
  readonly paymentPurpose: string;
  readonly permittedSettlementOptionRefs: readonly string[];
  readonly expiration: string;
  readonly proofOfEconomicIntentRef: string | null;
  readonly quotationRef: string | null;
  readonly requestCommitmentId: string;
  readonly signatureAlgorithm: string;
  readonly digitalSignatureHex: string;
  readonly isNotExecutionAuthority: true;
};

export type CanonicalSettlementRecord = {
  readonly settlementRecordId: string;
  readonly invoiceId: string | null;
  readonly paymentRequestId: string | null;
  readonly amountMinor: string;
  readonly currency: string;
  readonly beneficiaryRef: string;
  readonly settledAt: string;
  readonly settlementCapsuleId: string | null;
  readonly settlementCertificateId: string | null;
};

export type CreditNote = {
  readonly creditNoteId: string;
  readonly originalInvoiceId: string;
  readonly originalInvoiceCommitmentId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly reason: string;
  readonly issuedAt: string;
  readonly creditNoteCommitmentId: string;
  readonly signatureAlgorithm: string;
  readonly digitalSignatureHex: string;
};

export type InvoiceAmendment = {
  readonly amendmentId: string;
  readonly originalInvoiceId: string;
  readonly originalInvoiceCommitmentId: string;
  readonly amendedInvoice: SignedEconomicInvoice;
  readonly amendmentReason: string;
  readonly issuedAt: string;
};

export type PcdSigningCredential = {
  readonly credentialId: string;
  readonly principalRef: string;
  readonly signerRef: string;
  readonly keyId: string;
  readonly keyVersion: string;
  readonly secretUtf8: string;
  readonly legalEntityRef: string;
};

export type PcdInvoiceVerificationContext = {
  readonly nowUtc: string;
  readonly expectedIssuerRef?: string;
  readonly revokedInvoiceIds?: ReadonlySet<string>;
  readonly settlementRecords?: readonly CanonicalSettlementRecord[];
};

export type PcdInvoiceVerificationResult = {
  readonly valid: boolean;
  readonly commitmentIntact: boolean;
  readonly signatureValid: boolean;
  readonly arithmeticValid: boolean;
  readonly duplicateRisk: boolean;
  readonly reasons: readonly string[];
  readonly derivedPaymentStatus: InvoiceLifecycleStatus;
};

export type PcdAgreementAcceptanceContext = {
  readonly nowUtc: string;
  readonly signerAuthorized: boolean;
  readonly mandateActive: boolean;
  readonly representativeMandateRef: string;
  readonly representativeMandateVersion: string;
  readonly humanApprovalsPresent: boolean;
  readonly audienceAllowed: boolean;
  readonly agreementNotExpired: boolean;
};

export type PcdAgreementAcceptanceResult = {
  readonly accepted: boolean;
  readonly authorizesPayment: false;
  readonly reasons: readonly string[];
  readonly acceptanceRecord: AgreementAcceptanceRecord | null;
};

export type HeliosCommercialAdvisory = {
  readonly advisoryId: string;
  readonly kind:
    | 'INVOICE_SUMMARY'
    | 'CONTRACT_TERM_COMPARISON'
    | 'DUPLICATE_OBLIGATION'
    | 'PAYMENT_SCHEDULE_ANALYSIS'
    | 'COST_ESTIMATE'
    | 'ANOMALY';
  readonly summaryUtf8: string;
  readonly createsObligation: false;
  readonly executesPayment: false;
};

export type PcdDisclosureBundle = {
  readonly profile: PcdDisclosureProfile;
  readonly documentCommitmentIds: readonly string[];
  readonly redactedFields: readonly string[];
  readonly exportedAt: string;
};