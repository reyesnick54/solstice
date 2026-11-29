import { buildEconomicEvidenceCorrelationGraph } from './commitment.ts';
import type { VerEvidenceReferences } from './types.ts';

export type VerIntegrationBundle = {
  readonly economicMessageId: string;
  readonly commercialAgreementRef: string | null;
  readonly invoiceRef: string;
  readonly paymentRequestRef: string | null;
  readonly proofOfEconomicIntentId: string | null;
  readonly actionIntentId: string | null;
  readonly executionAuthorityDigest: string | null;
  readonly financialReservationId: string | null;
  readonly settlementCapsuleId: string | null;
  readonly financialTransactionRef: string | null;
  readonly settlementCertificateId: string | null;
  readonly deliveryEvidenceRefs: readonly string[];
  readonly reconciliationEvidenceRefs: readonly string[];
  readonly evidenceVaultRefs: readonly string[];
};

export function buildVerEvidenceRefsFromIssue(input: {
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
  readonly deliveryEvidenceRefs: readonly string[];
  readonly reconciliationEvidenceRefs: readonly string[];
  readonly evidenceVaultRefs: readonly string[];
}): VerEvidenceReferences {
  return Object.freeze({
    economicMessageRef: input.originalEconomicMessageRef,
    commercialAgreementRef: input.commercialAgreementRef,
    invoiceRef: input.invoiceRef,
    paymentRequestRef: input.paymentRequestRef,
    proofOfEconomicIntentRef: input.proofOfEconomicIntentRef,
    actionIntentRef: input.actionIntentRef,
    executionAuthorizationRef: input.executionAuthorizationRef,
    financialReservationRef: null,
    settlementCapsuleRef: input.settlementCapsuleRef,
    financialTransactionRef: input.financialTransactionRef,
    settlementCertificateRef: input.settlementCertificateRef,
    deliveryEvidenceRefs: input.deliveryEvidenceRefs,
    reconciliationEvidenceRefs: input.reconciliationEvidenceRefs,
    evidenceVaultRefs: input.evidenceVaultRefs,
  });
}

export function buildVerEvidenceRefsFromBundle(bundle: VerIntegrationBundle): VerEvidenceReferences {
  return Object.freeze({
    economicMessageRef: bundle.economicMessageId,
    commercialAgreementRef: bundle.commercialAgreementRef,
    invoiceRef: bundle.invoiceRef,
    paymentRequestRef: bundle.paymentRequestRef,
    proofOfEconomicIntentRef: bundle.proofOfEconomicIntentId,
    actionIntentRef: bundle.actionIntentId,
    executionAuthorizationRef: bundle.executionAuthorityDigest,
    financialReservationRef: bundle.financialReservationId,
    settlementCapsuleRef: bundle.settlementCapsuleId,
    financialTransactionRef: bundle.financialTransactionRef,
    settlementCertificateRef: bundle.settlementCertificateId,
    deliveryEvidenceRefs: bundle.deliveryEvidenceRefs,
    reconciliationEvidenceRefs: bundle.reconciliationEvidenceRefs,
    evidenceVaultRefs: bundle.evidenceVaultRefs,
  });
}

export function correlateVerEconomicEvidence(bundle: VerIntegrationBundle): string {
  return buildEconomicEvidenceCorrelationGraph(buildVerEvidenceRefsFromBundle(bundle));
}

/** Authenticated settlement evidence may inform invoice/agreement state without mutating ledger. */
export function deriveCommercialStateHintFromReceipt(input: {
  readonly receiptClassification: string;
  readonly settlementCertificateRef: string | null;
  readonly correlationGraphCommitment: string;
}): {
  readonly invoicePaymentState: 'OPEN' | 'PARTIAL' | 'PAID' | 'REFUNDED' | 'DISPUTED' | 'UNKNOWN';
  readonly evidenceBound: true;
} {
  const cls = input.receiptClassification;
  const invoicePaymentState =
    cls === 'SETTLEMENT_VERIFIED' || cls === 'RECONCILED'
      ? ('PAID' as const)
      : cls === 'PARTIALLY_SETTLED'
        ? ('PARTIAL' as const)
        : cls === 'REFUNDED'
          ? ('REFUNDED' as const)
          : cls === 'DISPUTED'
            ? ('DISPUTED' as const)
            : cls === 'REQUEST_ACKNOWLEDGEMENT' || cls === 'AUTHORIZATION_CONFIRMED' || cls === 'PAYMENT_SUBMITTED'
              ? ('OPEN' as const)
              : ('UNKNOWN' as const);
  void input.settlementCertificateRef;
  void input.correlationGraphCommitment;
  return Object.freeze({ invoicePaymentState, evidenceBound: true });
}