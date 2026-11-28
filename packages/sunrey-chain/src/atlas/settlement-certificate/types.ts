import type { SettlementFinalityClassification } from '../settlement-lifecycle/constants.ts';
import type { SettlementAmountCommitment } from '../settlement-lifecycle/types.ts';
import type {
  ASC_SCHEMA_VERSION,
  AscCertificateStatus,
  AscDisclosureProfile,
  AscSignatureAlgorithmId,
} from './constants.ts';

export type AscDomainBindings = {
  readonly economicInstructionCommitment: string;
  readonly authorizationCommitment: string;
  readonly policyCommitment: string;
  readonly financialReservationCommitment: string;
  readonly executionEvidenceCommitment: string;
  readonly settlementFinalityCommitment: string;
  readonly reconciliationOutcomeCommitment: string;
};

export type AscEvidenceReferences = {
  readonly settlementLegEvidenceRefs: readonly string[];
  readonly institutionalEvidenceCommitments: readonly string[];
  readonly ledgerPostingCommitments: readonly string[];
  readonly chainTransactionRefs: readonly string[];
  readonly externalProviderTransactionRefs: readonly string[];
  readonly evidenceVaultRefs: readonly string[];
};

export type AscReconciliationEvidence = {
  readonly reconciliationEvidenceCommitment: string;
  readonly reconciledAt: string | null;
  readonly reconciliationSourceRef: string | null;
};

export type AtlasSettlementCertificate = {
  readonly schemaVersion: typeof ASC_SCHEMA_VERSION;
  readonly protocolVersion: string;
  readonly certificateId: string;
  readonly settlementInstructionId: string;
  readonly economicIntentCommitment: string;
  readonly authorizedPrincipalCommitment: string;
  readonly authorizationEvidenceCommitment: string;
  readonly policyCommitment: string;
  readonly sourceAmount: SettlementAmountCommitment;
  readonly destinationAmount: SettlementAmountCommitment;
  readonly domainBindings: AscDomainBindings;
  readonly certificateBindingCommitment: string;
  readonly evidence: AscEvidenceReferences;
  readonly evidenceBundleRoot: string;
  readonly finalityClassification: SettlementFinalityClassification;
  readonly reconciliation: AscReconciliationEvidence;
  readonly chainAnchorRef: string | null;
  readonly createdAt: string;
  readonly issuerCredentialId: string;
  readonly issuerSignatureHex: string;
  readonly commitmentAlgorithmId: AscSignatureAlgorithmId;
  readonly certificateStatus: AscCertificateStatus;
  readonly supersededByCertificateId: string | null;
  readonly disputeRef: string | null;
  readonly invalidatedAt: string | null;
};

export type AscIssuerCredential = {
  readonly credentialId: string;
  readonly issuerInstitutionId: string;
  readonly publicKeyFingerprint: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
};

export type AscIssuerSigningSecret = {
  readonly credentialId: string;
  readonly issuerInstitutionId: string;
  readonly secretUtf8: string;
};

export type AscCertificateHistoryEntry = {
  readonly certificateId: string;
  readonly certificateStatus: AscCertificateStatus;
  readonly finalityClassification: SettlementFinalityClassification;
  readonly certificateBindingCommitment: string;
  readonly createdAt: string;
  readonly supersededByCertificateId: string | null;
  readonly disputeRef: string | null;
};

export type AscDisclosedCertificate = {
  readonly profile: AscDisclosureProfile;
  readonly certificateId: string;
  readonly disclosedFields: Readonly<Record<string, string | null>>;
  readonly disclosedAt: string;
};

export type AscDisputeRecord = {
  readonly disputeId: string;
  readonly certificateId: string;
  readonly raisedAt: string;
  readonly raisedByCredentialId: string;
  readonly reasonCode: string;
  readonly evidenceRef: string | null;
};

export type AscVerificationResult = {
  readonly valid: boolean;
  readonly reasons: readonly string[];
  readonly commitmentIntact: boolean;
  readonly signatureValid: boolean;
  readonly statusConsistentWithFinality: boolean;
  readonly evidenceReferencesVerified: boolean;
  readonly credentialValid: boolean;
  readonly versionCompatible: boolean;
  readonly disputedOrInvalidated: boolean;
};

export type AscMachineExportV1 = {
  readonly exportFormat: 'atlas.asc.machine.v1';
  readonly certificate: AtlasSettlementCertificate;
  readonly exportDigest: string;
};