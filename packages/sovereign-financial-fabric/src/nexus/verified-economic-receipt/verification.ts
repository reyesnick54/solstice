import {
  VER_NON_FINAL_PAYMENT_CLASSIFICATIONS,
  VER_PROTOCOL_VERSION,
  VER_SUPPORTED_SIGNATURE_ALGORITHMS,
} from './constants.ts';
import { assertReceiptClassificationTruth, assertVerifiedEconomicReceipt } from './commitment.ts';
import { verifyVerSignature } from './signing.ts';
import type { VerIssuerCredential, VerIssuerSigningSecret, VerVerificationResult, VerifiedEconomicReceipt } from './types.ts';

export type SettlementCertificateVerifierPort = {
  verify(input: {
    readonly settlementCertificateRef: string;
    readonly settlementCapsuleRef: string | null;
    readonly financialAmountMinor: string;
    readonly assetId: string;
  }): { readonly valid: boolean; readonly reasons: readonly string[] };
};

export type VerifyVerifiedEconomicReceiptInput = {
  readonly receipt: VerifiedEconomicReceipt;
  readonly credential: VerIssuerCredential;
  readonly signingSecret: VerIssuerSigningSecret;
  readonly nowUtc: string;
  readonly expectedAmountMinor?: string;
  readonly expectedAssetId?: string;
  readonly expectedSettlementCertificateRef?: string;
  readonly requireReconciled?: boolean;
  readonly settlementCertificateVerifier?: SettlementCertificateVerifierPort;
  readonly chainAvailable?: boolean;
  readonly offlineMode?: boolean;
  readonly historicalSupersessionReceiptId?: string | null;
};

export function verifyVerifiedEconomicReceipt(input: VerifyVerifiedEconomicReceiptInput): VerVerificationResult {
  const reasons: string[] = [];
  const offlineMode = input.offlineMode === true || input.chainAvailable === false;

  const commitmentIntact = assertVerifiedEconomicReceipt(input.receipt);
  if (!commitmentIntact) {
    reasons.push('COMMITMENT_INTEGRITY_FAILED');
  }

  const versionCompatible =
    input.receipt.protocolVersion === VER_PROTOCOL_VERSION &&
    (VER_SUPPORTED_SIGNATURE_ALGORITHMS as readonly string[]).includes(input.receipt.signatureAlgorithmId);
  if (!versionCompatible) {
    reasons.push('VERSION_INCOMPATIBLE');
  }

  let issuerValid = true;
  if (input.credential.revokedAt !== null) {
    reasons.push('ISSUER_CREDENTIAL_REVOKED');
    issuerValid = false;
  }
  if (Date.parse(input.nowUtc) > Date.parse(input.credential.expiresAt)) {
    reasons.push('ISSUER_CREDENTIAL_EXPIRED');
    issuerValid = false;
  }
  if (input.receipt.issuerCredentialId !== input.credential.credentialId) {
    reasons.push('ISSUER_CREDENTIAL_MISMATCH');
    issuerValid = false;
  }

  const signatureValid = verifyVerSignature(input.receipt, input.signingSecret);
  if (!signatureValid) {
    reasons.push('ISSUER_SIGNATURE_INVALID');
  }

  const classificationTruthful = assertReceiptClassificationTruth(
    input.receipt.receiptClassification,
    input.receipt.settlementClassification,
  );
  if (!classificationTruthful) {
    reasons.push('RECEIPT_SETTLEMENT_TRUTH_MISMATCH');
  }
  if (
    (VER_NON_FINAL_PAYMENT_CLASSIFICATIONS as readonly string[]).includes(input.receipt.receiptClassification) &&
    (input.receipt.settlementClassification === 'VERIFIED_COMPLETE' ||
      input.receipt.settlementClassification === 'RECONCILED_COMPLETE')
  ) {
    reasons.push('FALSE_FINAL_SETTLEMENT_CLAIM');
  }

  let amountVerified = true;
  if (input.expectedAmountMinor !== undefined && input.receipt.financialAmount.amountMinor !== input.expectedAmountMinor) {
    reasons.push('AMOUNT_MISMATCH');
    amountVerified = false;
  }

  let currencyVerified = true;
  if (input.expectedAssetId !== undefined && input.receipt.financialAmount.assetId !== input.expectedAssetId) {
    reasons.push('CURRENCY_MISMATCH');
    currencyVerified = false;
  }

  let settlementCertificateCorrelated = true;
  if (input.expectedSettlementCertificateRef !== undefined) {
    if (input.receipt.settlementCertificateRef !== input.expectedSettlementCertificateRef) {
      reasons.push('SETTLEMENT_CERTIFICATE_REF_MISMATCH');
      settlementCertificateCorrelated = false;
    }
  }
  if (input.settlementCertificateVerifier && input.receipt.settlementCertificateRef) {
    const cert = input.settlementCertificateVerifier.verify({
      settlementCertificateRef: input.receipt.settlementCertificateRef,
      settlementCapsuleRef: input.receipt.settlementCapsuleRef,
      financialAmountMinor: input.receipt.financialAmount.amountMinor,
      assetId: input.receipt.financialAmount.assetId,
    });
    if (!cert.valid) {
      reasons.push(...cert.reasons);
      settlementCertificateCorrelated = false;
    }
  }

  let reconciliationVerified = true;
  if (input.requireReconciled && input.receipt.reconciliationClassification !== 'COMPLETE') {
    reasons.push('RECONCILIATION_INCOMPLETE');
    reconciliationVerified = false;
  }
  if (
    input.receipt.receiptClassification === 'RECONCILED' &&
    input.receipt.reconciliationClassification !== 'COMPLETE'
  ) {
    reasons.push('RECONCILED_CLASSIFICATION_INCONSISTENT');
    reconciliationVerified = false;
  }

  const superseded =
    input.receipt.receiptClassification === 'SUPERSEDED' || input.receipt.supersededByReceiptId !== null;
  if (
    input.historicalSupersessionReceiptId &&
    input.receipt.supersededByReceiptId !== input.historicalSupersessionReceiptId
  ) {
    reasons.push('SUPERSESSION_POINTER_MISMATCH');
  }

  const disputed = input.receipt.receiptClassification === 'DISPUTED' || input.receipt.disputeRef !== null;

  let chainAnchorChecked = true;
  if (input.receipt.chainAnchorRef !== null && input.chainAvailable === false) {
    chainAnchorChecked = false;
  }

  const offlineScope: VerVerificationResult['offlineScope'] =
    offlineMode || input.chainAvailable === false ? 'SIGNATURE_AND_COMMITMENTS_ONLY' : 'FULL';

  const valid = reasons.length === 0;
  return Object.freeze({
    valid,
    reasons: Object.freeze(reasons),
    signatureValid,
    commitmentIntact,
    issuerValid,
    amountVerified,
    currencyVerified,
    classificationTruthful,
    settlementCertificateCorrelated,
    reconciliationVerified,
    superseded,
    disputed,
    offlineScope,
    chainAnchorChecked,
    versionCompatible,
  });
}

/** Read-only verification — never posts journals or issues Execution Authority. */
export const ReceiptVerificationEngine = Object.freeze({
  verify: verifyVerifiedEconomicReceipt,
});