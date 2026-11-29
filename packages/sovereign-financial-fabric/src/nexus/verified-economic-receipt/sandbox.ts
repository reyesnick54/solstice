/**
 * SFF3-043 simulation scenarios — verification and delivery only; no financial mutations.
 */

import { buildEncryptedNexusDelivery, createVerDeliveryTracker } from './delivery.ts';
import { buildVerDisclosedReceipt, discloseVerReceipt } from './privacy.ts';
import { recordVerDispute, recordVerRefund, supersedeVerifiedReceipt } from './lifecycle.ts';
import { buildVerHumanRepresentation, exportVerMachineV1 } from './export.ts';
import { buildVerFixtureReceipt, verFixtureCredential, verFixtureSigningSecret, VER_FIXTURE_NOW } from './fixtures.ts';
import { verifyVerifiedEconomicReceipt } from './verification.ts';
import { createVerService } from './service.ts';
import { buildEconomicEvidenceCorrelationGraph } from './commitment.ts';
import { buildVerEvidenceRefsFromBundle } from './integration.ts';
import type { VerReceiptBuildMaterial } from './commitment.ts';

export function runVerSandboxScenarios(): {
  readonly scenarios: Readonly<Record<string, boolean>>;
  readonly mayMutateFinancialState: false;
} {
  const credential = verFixtureCredential();
  const secret = verFixtureSigningSecret();
  const service = createVerService();
  const scenarios: Record<string, boolean> = {};

  // A — completed invoice payment generates verified receipt
  const verified = buildVerFixtureReceipt('verified');
  scenarios.A_completed_payment = verifyVerifiedEconomicReceipt({
    receipt: verified,
    credential,
    signingSecret: secret,
    nowUtc: VER_FIXTURE_NOW,
  }).valid;

  // B — partial receipt
  const partial = buildVerFixtureReceipt('partial');
  scenarios.B_partial_settlement =
    partial.receiptClassification === 'PARTIALLY_SETTLED' &&
    verifyVerifiedEconomicReceipt({ receipt: partial, credential, signingSecret: secret, nowUtc: VER_FIXTURE_NOW }).valid;

  // C — acknowledgement must not verify as final settlement claim
  const ack = buildVerFixtureReceipt('acknowledgement');
  scenarios.C_ack_not_final =
    ack.settlementClassification === 'NOT_SETTLED' && ack.receiptClassification !== 'SETTLEMENT_VERIFIED';

  // D — encrypted NEXUS delivery
  const tracker = createVerDeliveryTracker();
  const delivery = buildEncryptedNexusDelivery({
    receipt: verified,
    recipientIdentityRef: 'id:merchant-fixture',
    senderIdentityRef: verified.issuerIdentityRef,
    deliveredAt: VER_FIXTURE_NOW,
    idempotencyKey: 'idem:ver:d:001',
    tracker,
  });
  scenarios.D_encrypted_delivery = delivery.envelope.ciphertextRef.startsWith('cipher:nexus:ver:') && !delivery.financialEffect;

  // E — auditor selective disclosure
  const disclosed = discloseVerReceipt('AUDITOR', verified, VER_FIXTURE_NOW);
  scenarios.E_auditor_disclosure = disclosed.profile === 'AUDITOR' && disclosed.disclosedFields.receiptId === verified.receiptId;

  // F — modified receipt fails verification
  const tampered = { ...verified, financialAmount: { ...verified.financialAmount, amountMinor: '1' } };
  scenarios.F_tamper_fails = !verifyVerifiedEconomicReceipt({
    receipt: tampered,
    credential,
    signingSecret: secret,
    nowUtc: VER_FIXTURE_NOW,
  }).valid;

  // G — refund preserves history
  const refs = buildVerEvidenceRefsFromBundle({
    economicMessageId: verified.originalEconomicMessageRef,
    commercialAgreementRef: verified.commercialAgreementRef,
    invoiceRef: verified.invoiceRef,
    paymentRequestRef: verified.paymentRequestRef,
    proofOfEconomicIntentId: verified.proofOfEconomicIntentRef,
    actionIntentId: verified.actionIntentRef,
    executionAuthorityDigest: verified.executionAuthorizationRef,
    financialReservationId: 'res:refund',
    settlementCapsuleId: verified.settlementCapsuleRef,
    financialTransactionRef: verified.financialTransactionRef,
    settlementCertificateId: verified.settlementCertificateRef,
    deliveryEvidenceRefs: verified.deliveryEvidenceRefs,
    reconciliationEvidenceRefs: ['recon:refund'],
    evidenceVaultRefs: ['ev:refund'],
  });
  const refundMaterial: VerReceiptBuildMaterial = {
    protocolVersion: verified.protocolVersion,
    originalEconomicMessageRef: verified.originalEconomicMessageRef,
    commercialAgreementRef: verified.commercialAgreementRef,
    invoiceRef: verified.invoiceRef,
    paymentRequestRef: verified.paymentRequestRef,
    proofOfEconomicIntentRef: verified.proofOfEconomicIntentRef,
    actionIntentRef: verified.actionIntentRef,
    executionAuthorizationRef: verified.executionAuthorizationRef,
    settlementCapsuleRef: verified.settlementCapsuleRef,
    financialTransactionRef: verified.financialTransactionRef,
    settlementCertificateRef: verified.settlementCertificateRef,
    financialAmount: verified.financialAmount,
    receiptClassification: 'REFUNDED',
    settlementClassification: 'REFUNDED',
    reconciliationClassification: 'COMPLETE',
    deliveryEvidenceRefs: verified.deliveryEvidenceRefs,
    issuerIdentityRef: verified.issuerIdentityRef,
    issuerCredentialId: verified.issuerCredentialId,
    signingKeyVersion: verified.signingKeyVersion,
    createdAt: VER_FIXTURE_NOW,
    commercialTermsHidingCommitment: verified.commercialTermsHidingCommitment,
    amountHidingCommitment: verified.amountHidingCommitment,
    correlationGraphCommitment: buildEconomicEvidenceCorrelationGraph(refs),
  };
  const refunded = recordVerRefund({ receipt: verified, refundMaterial, signingSecret: secret, refundRef: 'refund:001' });
  scenarios.G_refund_history = refunded.receiptClassification === 'REFUNDED';

  // H — offline verification
  scenarios.H_offline =
    verifyVerifiedEconomicReceipt({
      receipt: verified,
      credential,
      signingSecret: secret,
      nowUtc: VER_FIXTURE_NOW,
      chainAvailable: false,
      offlineMode: true,
    }).offlineScope === 'SIGNATURE_AND_COMMITMENTS_ONLY';

  // I — duplicate delivery idempotent
  const dup1 = buildEncryptedNexusDelivery({
    receipt: verified,
    recipientIdentityRef: 'id:merchant',
    senderIdentityRef: verified.issuerIdentityRef,
    deliveredAt: VER_FIXTURE_NOW,
    idempotencyKey: 'idem:duplicate',
    tracker,
  });
  const dup2 = buildEncryptedNexusDelivery({
    receipt: verified,
    recipientIdentityRef: 'id:merchant',
    senderIdentityRef: verified.issuerIdentityRef,
    deliveredAt: VER_FIXTURE_NOW,
    idempotencyKey: 'idem:duplicate',
    tracker,
  });
  scenarios.I_duplicate_delivery = dup2.duplicate === true && dup1.financialEffect === false;

  // J — disclosure scope exceeded
  let scopeBlocked = false;
  try {
    buildVerDisclosedReceipt({
      profile: 'PAYER',
      receipt: verified,
      disclosedAt: VER_FIXTURE_NOW,
      extraRequestedFields: ['correlationGraphCommitment'],
    });
  } catch {
    scopeBlocked = true;
  }
  scenarios.J_disclosure_scope = scopeBlocked;

  void service;
  void exportVerMachineV1(verified);
  void buildVerHumanRepresentation(verified, true, false, VER_FIXTURE_NOW);
  void recordVerDispute;
  void supersedeVerifiedReceipt;

  return Object.freeze({ scenarios: Object.freeze(scenarios), mayMutateFinancialState: false });
}