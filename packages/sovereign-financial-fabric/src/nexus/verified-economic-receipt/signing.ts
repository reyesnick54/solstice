import { VER_SCHEMA_VERSION, VER_SIGNATURE_ALGORITHM } from './constants.ts';
import {
  assertReceiptClassificationTruth,
  deriveReceiptId,
  receiptEvidenceCommitment,
  type VerReceiptBuildMaterial,
} from './commitment.ts';
import { verSignatureDomainMaterial, verSimulationHmacHex, verSimulationVerifyHmac } from './crypto.ts';
import type { VerIssuerSigningSecret, VerifiedEconomicReceipt } from './types.ts';

export function verSignatureMaterial(receipt: VerifiedEconomicReceipt): string {
  return verSignatureDomainMaterial({
    receiptId: receipt.receiptId,
    evidenceCommitment: receipt.evidenceCommitment,
    correlationGraphCommitment: receipt.correlationGraphCommitment,
    receiptClassification: receipt.receiptClassification,
    settlementClassification: receipt.settlementClassification,
    issuerIdentityRef: receipt.issuerIdentityRef,
    signingKeyVersion: receipt.signingKeyVersion,
    createdAt: receipt.createdAt,
  });
}

export function signVerifiedEconomicReceipt(
  material: VerReceiptBuildMaterial,
  signingSecret: VerIssuerSigningSecret,
): VerifiedEconomicReceipt {
  if (signingSecret.credentialId !== material.issuerCredentialId) {
    throw new Error('issuer credential mismatch');
  }
  if (signingSecret.issuerIdentityRef !== material.issuerIdentityRef) {
    throw new Error('issuer identity mismatch');
  }
  if (!assertReceiptClassificationTruth(material.receiptClassification, material.settlementClassification)) {
    throw new Error('receipt classification does not match settlement truth');
  }

  const evidenceCommitment = receiptEvidenceCommitment(material);
  const receiptId = deriveReceiptId(evidenceCommitment, material.issuerIdentityRef);

  const unsigned: VerifiedEconomicReceipt = Object.freeze({
    schemaVersion: VER_SCHEMA_VERSION,
    protocolVersion: material.protocolVersion,
    receiptId,
    originalEconomicMessageRef: material.originalEconomicMessageRef,
    commercialAgreementRef: material.commercialAgreementRef,
    invoiceRef: material.invoiceRef,
    paymentRequestRef: material.paymentRequestRef,
    proofOfEconomicIntentRef: material.proofOfEconomicIntentRef,
    actionIntentRef: material.actionIntentRef,
    executionAuthorizationRef: material.executionAuthorizationRef,
    settlementCapsuleRef: material.settlementCapsuleRef,
    financialTransactionRef: material.financialTransactionRef,
    settlementCertificateRef: material.settlementCertificateRef,
    financialAmount: material.financialAmount,
    receiptClassification: material.receiptClassification,
    settlementClassification: material.settlementClassification,
    reconciliationClassification: material.reconciliationClassification,
    deliveryEvidenceRefs: material.deliveryEvidenceRefs,
    issuerIdentityRef: material.issuerIdentityRef,
    issuerCredentialId: material.issuerCredentialId,
    signingKeyVersion: material.signingKeyVersion,
    createdAt: material.createdAt,
    evidenceCommitment,
    correlationGraphCommitment: material.correlationGraphCommitment,
    commercialTermsHidingCommitment: material.commercialTermsHidingCommitment,
    amountHidingCommitment: material.amountHidingCommitment,
    chainAnchorRef: null,
    issuerSignatureHex: '',
    signatureAlgorithmId: VER_SIGNATURE_ALGORITHM,
    supersededByReceiptId: null,
    disputeRef: null,
    refundRef: null,
  });

  const signatureHex = verSimulationHmacHex(signingSecret.secretUtf8, verSignatureMaterial(unsigned));
  return Object.freeze({ ...unsigned, issuerSignatureHex: signatureHex });
}

export function verifyVerSignature(receipt: VerifiedEconomicReceipt, signingSecret: VerIssuerSigningSecret): boolean {
  if (receipt.issuerCredentialId !== signingSecret.credentialId) {
    return false;
  }
  return verSimulationVerifyHmac(signingSecret.secretUtf8, verSignatureMaterial(receipt), receipt.issuerSignatureHex);
}