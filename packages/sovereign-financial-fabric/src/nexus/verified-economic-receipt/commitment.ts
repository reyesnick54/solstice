import { objectCommitmentId, protocolRecordToCanonical } from '@solstice/sff-shared-foundations';

import {
  VER_BINDING_DOMAIN,
  VER_CORRELATION_GRAPH_DOMAIN,
  VER_PROTOCOL_VERSION,
  VER_TRUTH_SETTLEMENT_FOR_RECEIPT,
  type VerReceiptClassification,
  type VerReconciliationClassification,
  type VerSettlementClassification,
} from './constants.ts';
import type { VerEvidenceReferences, VerFinancialAmount, VerifiedEconomicReceipt } from './types.ts';

export type VerReceiptBuildMaterial = {
  readonly protocolVersion: string;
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
  readonly commercialTermsHidingCommitment: string | null;
  readonly amountHidingCommitment: string | null;
  readonly correlationGraphCommitment: string;
};

export function buildEconomicEvidenceCorrelationGraph(input: VerEvidenceReferences): string {
  const nodes = Object.freeze([
    { role: 'ECONOMIC_COMMUNICATION', ref: input.economicMessageRef },
    { role: 'COMMERCIAL_AGREEMENT', ref: input.commercialAgreementRef },
    { role: 'PAYMENT_REQUEST', ref: input.paymentRequestRef },
    { role: 'PROOF_OF_ECONOMIC_INTENT', ref: input.proofOfEconomicIntentRef },
    { role: 'ACTION_INTENT', ref: input.actionIntentRef },
    { role: 'EXECUTION_AUTHORIZATION', ref: input.executionAuthorizationRef },
    { role: 'FINANCIAL_RESERVATION', ref: input.financialReservationRef },
    { role: 'SETTLEMENT_CAPSULE', ref: input.settlementCapsuleRef },
    { role: 'FINANCIAL_EXECUTION', ref: input.financialTransactionRef },
    { role: 'SETTLEMENT_FINALITY', ref: input.settlementCertificateRef },
    { role: 'RECONCILIATION', ref: input.reconciliationEvidenceRefs[0] ?? null },
    { role: 'ECONOMIC_RECEIPT', ref: null },
  ]);
  const edges = Object.freeze(
    [
      ['ECONOMIC_COMMUNICATION', 'COMMERCIAL_AGREEMENT'],
      ['ECONOMIC_COMMUNICATION', 'PAYMENT_REQUEST'],
      ['PAYMENT_REQUEST', 'PROOF_OF_ECONOMIC_INTENT'],
      ['PROOF_OF_ECONOMIC_INTENT', 'ACTION_INTENT'],
      ['ACTION_INTENT', 'EXECUTION_AUTHORIZATION'],
      ['EXECUTION_AUTHORIZATION', 'FINANCIAL_RESERVATION'],
      ['FINANCIAL_RESERVATION', 'SETTLEMENT_CAPSULE'],
      ['SETTLEMENT_CAPSULE', 'FINANCIAL_EXECUTION'],
      ['FINANCIAL_EXECUTION', 'SETTLEMENT_FINALITY'],
      ['SETTLEMENT_FINALITY', 'RECONCILIATION'],
      ['RECONCILIATION', 'ECONOMIC_RECEIPT'],
    ] as const,
  );
  const graphRecord = {
    kind: 'ECONOMIC_EVIDENCE_CORRELATION_GRAPH',
    graphVersion: '1',
    nodes: nodes.map((n) => Object.freeze({ role: n.role, ref: n.ref ?? 'null' })),
    edges: edges.map(([from, to]) => Object.freeze({ from, to })),
    vaultRefs: input.evidenceVaultRefs,
    deliveryRefs: input.deliveryEvidenceRefs,
  };
  return objectCommitmentId(VER_CORRELATION_GRAPH_DOMAIN, graphRecord);
}

export function assertReceiptClassificationTruth(
  receiptClassification: VerReceiptClassification,
  settlementClassification: VerSettlementClassification,
): boolean {
  const allowed = VER_TRUTH_SETTLEMENT_FOR_RECEIPT[receiptClassification];
  return (allowed as readonly string[]).includes(settlementClassification);
}

export function receiptEvidenceCommitment(material: VerReceiptBuildMaterial): string {
  const canonical = protocolRecordToCanonical({
    domain: VER_BINDING_DOMAIN,
    ...material,
    isNotExecutionAuthority: true,
  });
  return objectCommitmentId(VER_BINDING_DOMAIN, { kind: 'RECEIPT_EVIDENCE_COMMITMENT', material: canonical });
}

export function deriveReceiptId(evidenceCommitment: string, issuerIdentityRef: string): string {
  return objectCommitmentId(VER_BINDING_DOMAIN, {
    kind: 'RECEIPT_ID',
    evidenceCommitment,
    issuerIdentityRef,
  }).slice(0, 48);
}

export function assertVerifiedEconomicReceipt(receipt: VerifiedEconomicReceipt): boolean {
  const material: VerReceiptBuildMaterial = {
    protocolVersion: receipt.protocolVersion,
    originalEconomicMessageRef: receipt.originalEconomicMessageRef,
    commercialAgreementRef: receipt.commercialAgreementRef,
    invoiceRef: receipt.invoiceRef,
    paymentRequestRef: receipt.paymentRequestRef,
    proofOfEconomicIntentRef: receipt.proofOfEconomicIntentRef,
    actionIntentRef: receipt.actionIntentRef,
    executionAuthorizationRef: receipt.executionAuthorizationRef,
    settlementCapsuleRef: receipt.settlementCapsuleRef,
    financialTransactionRef: receipt.financialTransactionRef,
    settlementCertificateRef: receipt.settlementCertificateRef,
    financialAmount: receipt.financialAmount,
    receiptClassification: receipt.receiptClassification,
    settlementClassification: receipt.settlementClassification,
    reconciliationClassification: receipt.reconciliationClassification,
    deliveryEvidenceRefs: receipt.deliveryEvidenceRefs,
    issuerIdentityRef: receipt.issuerIdentityRef,
    issuerCredentialId: receipt.issuerCredentialId,
    signingKeyVersion: receipt.signingKeyVersion,
    createdAt: receipt.createdAt,
    commercialTermsHidingCommitment: receipt.commercialTermsHidingCommitment,
    amountHidingCommitment: receipt.amountHidingCommitment,
    correlationGraphCommitment: receipt.correlationGraphCommitment,
  };
  const expected = receiptEvidenceCommitment(material);
  return expected === receipt.evidenceCommitment;
}

export function defaultProtocolVersion(): string {
  return VER_PROTOCOL_VERSION;
}