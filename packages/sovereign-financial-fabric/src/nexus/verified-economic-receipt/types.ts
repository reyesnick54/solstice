import type {
  VER_SCHEMA_VERSION,
  VER_SIGNATURE_ALGORITHM,
  VerDisclosureProfile,
  VerReceiptClassification,
  VerReconciliationClassification,
  VerSettlementClassification,
} from './constants.ts';

export type VerSignatureAlgorithm = typeof VER_SIGNATURE_ALGORITHM;

export type VerFinancialAmount = {
  readonly amountMinor: string;
  readonly assetId: string;
};

export type VerEvidenceReferences = {
  readonly economicMessageRef: string;
  readonly commercialAgreementRef: string | null;
  readonly invoiceRef: string;
  readonly paymentRequestRef: string | null;
  readonly proofOfEconomicIntentRef: string | null;
  readonly actionIntentRef: string | null;
  readonly executionAuthorizationRef: string | null;
  readonly financialReservationRef: string | null;
  readonly settlementCapsuleRef: string | null;
  readonly financialTransactionRef: string | null;
  readonly settlementCertificateRef: string | null;
  readonly deliveryEvidenceRefs: readonly string[];
  readonly reconciliationEvidenceRefs: readonly string[];
  readonly evidenceVaultRefs: readonly string[];
};

export type VerifiedEconomicReceipt = {
  readonly schemaVersion: typeof VER_SCHEMA_VERSION;
  readonly protocolVersion: string;
  readonly receiptId: string;
  readonly originalEconomicMessageRef: string;
  readonly commercialAgreementRef: string | null;
  readonly invoiceRef: string;
  readonly paymentRequestRef: string | null;
  readonly proofOfEconomicIntentRef: string | null;
  readonly actionIntentRef: string | null;
  readonly executionAuthorizationRef: string | null;
  readonly settlementCapsuleRef: string | null;
  readonly financialTransactionRef: string | null;
  readonly settlementCertificateRef: string | null;
  readonly financialAmount: VerFinancialAmount;
  readonly receiptClassification: VerReceiptClassification;
  readonly settlementClassification: VerSettlementClassification;
  readonly reconciliationClassification: VerReconciliationClassification;
  readonly deliveryEvidenceRefs: readonly string[];
  readonly issuerIdentityRef: string;
  readonly issuerCredentialId: string;
  readonly signingKeyVersion: string;
  readonly createdAt: string;
  readonly evidenceCommitment: string;
  readonly correlationGraphCommitment: string;
  readonly commercialTermsHidingCommitment: string | null;
  readonly amountHidingCommitment: string | null;
  readonly chainAnchorRef: string | null;
  readonly issuerSignatureHex: string;
  readonly signatureAlgorithmId: VerSignatureAlgorithm;
  readonly supersededByReceiptId: string | null;
  readonly disputeRef: string | null;
  readonly refundRef: string | null;
};

export type VerIssuerCredential = {
  readonly credentialId: string;
  readonly issuerIdentityRef: string;
  readonly publicKeyFingerprint: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
};

export type VerIssuerSigningSecret = {
  readonly credentialId: string;
  readonly issuerIdentityRef: string;
  readonly secretUtf8: string;
};

export type VerDisclosedReceipt = {
  readonly profile: VerDisclosureProfile;
  readonly receiptId: string;
  readonly disclosedFields: Readonly<Record<string, string | null>>;
  readonly disclosedAt: string;
};

export type VerVerificationResult = {
  readonly valid: boolean;
  readonly reasons: readonly string[];
  readonly signatureValid: boolean;
  readonly commitmentIntact: boolean;
  readonly issuerValid: boolean;
  readonly amountVerified: boolean;
  readonly currencyVerified: boolean;
  readonly classificationTruthful: boolean;
  readonly settlementCertificateCorrelated: boolean;
  readonly reconciliationVerified: boolean;
  readonly superseded: boolean;
  readonly disputed: boolean;
  readonly offlineScope: 'FULL' | 'SIGNATURE_AND_COMMITMENTS_ONLY';
  readonly chainAnchorChecked: boolean;
  readonly versionCompatible: boolean;
};

export type VerReceiptHistoryEntry = {
  readonly receiptId: string;
  readonly receiptClassification: VerReceiptClassification;
  readonly evidenceCommitment: string;
  readonly createdAt: string;
  readonly supersededByReceiptId: string | null;
  readonly disputeRef: string | null;
  readonly refundRef: string | null;
};

export type VerMachineExportV1 = {
  readonly exportFormat: 'nexus.ver.machine.v1';
  readonly receipt: VerifiedEconomicReceipt;
  readonly exportDigest: string;
};

export type VerHumanRepresentationV1 = {
  readonly format: 'nexus.ver.human.v1';
  readonly receiptId: string;
  readonly title: string;
  readonly summaryLines: readonly string[];
  readonly verificationStatus: 'VERIFIED' | 'INVALID' | 'OFFLINE_PARTIAL';
  readonly generatedAt: string;
};

export type VerEncryptedDeliveryEnvelope = {
  readonly deliveryId: string;
  readonly receiptId: string;
  readonly recipientIdentityRef: string;
  readonly ciphertextRef: string;
  readonly deliveredAt: string;
  readonly idempotencyKey: string;
};

export type VerOfflineVerificationNotice = {
  readonly offlineVerification: true;
  readonly signatureVerified: boolean;
  readonly settlementStatusCurrent: boolean;
  readonly revocationChecked: boolean;
  readonly chainAnchorChecked: boolean;
};