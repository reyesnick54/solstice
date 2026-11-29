import { buildEconomicEvidenceCorrelationGraph, defaultProtocolVersion } from './commitment.ts';
import { verHidingCommitment, verRandomHidingSalt } from './crypto.ts';
import { signVerifiedEconomicReceipt } from './signing.ts';
import type { VerEvidenceReferences, VerIssuerCredential, VerIssuerSigningSecret, VerifiedEconomicReceipt } from './types.ts';

export const VER_FIXTURE_NOW = '2026-11-29T10:00:00.000Z';
export const VER_FIXTURE_ISSUER = 'id:nexus-ver-issuer-sim';
export const VER_FIXTURE_CREDENTIAL_ID = 'ver-issuer-cred-001';
export const VER_FIXTURE_AMOUNT_MINOR = '150000';
export const VER_FIXTURE_ASSET = 'USD';

export const verFixtureCredential = (): VerIssuerCredential =>
  Object.freeze({
    credentialId: VER_FIXTURE_CREDENTIAL_ID,
    issuerIdentityRef: VER_FIXTURE_ISSUER,
    publicKeyFingerprint: 'fp:ver-fixture-001',
    issuedAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2027-01-01T00:00:00.000Z',
    revokedAt: null,
  });

export const verFixtureSigningSecret = (): VerIssuerSigningSecret =>
  Object.freeze({
    credentialId: VER_FIXTURE_CREDENTIAL_ID,
    issuerIdentityRef: VER_FIXTURE_ISSUER,
    secretUtf8: 'ver-fixture-signing-secret',
  });

export function verFixtureEvidenceRefs(overrides: Partial<VerEvidenceReferences> = {}): VerEvidenceReferences {
  return Object.freeze({
    economicMessageRef: overrides.economicMessageRef ?? 'msg:fixture-invoice-001',
    commercialAgreementRef: overrides.commercialAgreementRef ?? 'agr:fixture-001',
    invoiceRef: overrides.invoiceRef ?? 'inv:fixture-001',
    paymentRequestRef: overrides.paymentRequestRef ?? 'payreq:fixture-001',
    proofOfEconomicIntentRef: overrides.proofOfEconomicIntentRef ?? 'pei:fixture-001',
    actionIntentRef: overrides.actionIntentRef ?? 'intent:fixture-001',
    executionAuthorizationRef: overrides.executionAuthorizationRef ?? 'ea-digest-fixture',
    financialReservationRef: overrides.financialReservationRef ?? 'res:fixture-001',
    settlementCapsuleRef: overrides.settlementCapsuleRef ?? 'esc:fixture-001',
    financialTransactionRef: overrides.financialTransactionRef ?? 'txn:fixture-001',
    settlementCertificateRef: overrides.settlementCertificateRef ?? 'asc:fixture-001',
    deliveryEvidenceRefs: overrides.deliveryEvidenceRefs ?? Object.freeze(['delivery:fixture-001']),
    reconciliationEvidenceRefs: overrides.reconciliationEvidenceRefs ?? Object.freeze(['recon:fixture-001']),
    evidenceVaultRefs: overrides.evidenceVaultRefs ?? Object.freeze(['ev:vault:fixture-001']),
  });
}

export type VerFixtureVariant = 'acknowledgement' | 'partial' | 'verified' | 'reconciled' | 'payment_submitted';

export function buildVerFixtureReceipt(variant: VerFixtureVariant): VerifiedEconomicReceipt {
  const salt = verRandomHidingSalt();
  const refs = verFixtureEvidenceRefs();
  const correlationGraphCommitment = buildEconomicEvidenceCorrelationGraph(refs);
  const termsHiding = verHidingCommitment(salt, 'COMMERCIAL_TERMS', 'terms:confidential:fixture');
  const amountHiding = verHidingCommitment(salt, 'AMOUNT_DETAIL', VER_FIXTURE_AMOUNT_MINOR);

  const classification =
    variant === 'acknowledgement'
      ? { receipt: 'REQUEST_ACKNOWLEDGEMENT' as const, settlement: 'NOT_SETTLED' as const, recon: 'NOT_APPLICABLE' as const }
      : variant === 'payment_submitted'
        ? { receipt: 'PAYMENT_SUBMITTED' as const, settlement: 'PAYMENT_SUBMITTED_ONLY' as const, recon: 'PENDING' as const }
        : variant === 'partial'
          ? { receipt: 'PARTIALLY_SETTLED' as const, settlement: 'PARTIAL' as const, recon: 'PARTIAL' as const }
          : variant === 'reconciled'
            ? { receipt: 'RECONCILED' as const, settlement: 'RECONCILED_COMPLETE' as const, recon: 'COMPLETE' as const }
            : { receipt: 'SETTLEMENT_VERIFIED' as const, settlement: 'VERIFIED_COMPLETE' as const, recon: 'COMPLETE' as const };

  return signVerifiedEconomicReceipt(
    {
      protocolVersion: defaultProtocolVersion(),
      originalEconomicMessageRef: refs.economicMessageRef,
      commercialAgreementRef: refs.commercialAgreementRef,
      invoiceRef: refs.invoiceRef,
      paymentRequestRef: refs.paymentRequestRef,
      proofOfEconomicIntentRef: refs.proofOfEconomicIntentRef,
      actionIntentRef: refs.actionIntentRef,
      executionAuthorizationRef: refs.executionAuthorizationRef,
      settlementCapsuleRef: refs.settlementCapsuleRef,
      financialTransactionRef: refs.financialTransactionRef,
      settlementCertificateRef: variant === 'acknowledgement' || variant === 'payment_submitted' ? null : refs.settlementCertificateRef,
      financialAmount: Object.freeze({ amountMinor: VER_FIXTURE_AMOUNT_MINOR, assetId: VER_FIXTURE_ASSET }),
      receiptClassification: classification.receipt,
      settlementClassification: classification.settlement,
      reconciliationClassification: classification.recon,
      deliveryEvidenceRefs: refs.deliveryEvidenceRefs,
      issuerIdentityRef: VER_FIXTURE_ISSUER,
      issuerCredentialId: VER_FIXTURE_CREDENTIAL_ID,
      signingKeyVersion: 'v1',
      createdAt: VER_FIXTURE_NOW,
      commercialTermsHidingCommitment: termsHiding,
      amountHidingCommitment: amountHiding,
      correlationGraphCommitment,
    },
    verFixtureSigningSecret(),
  );
}