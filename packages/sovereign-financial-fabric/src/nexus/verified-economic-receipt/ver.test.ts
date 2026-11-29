import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY,
  VER_GOLDEN_CORRELATION_COMMITMENT,
  VER_GOLDEN_VECTOR,
  buildVerFixtureReceipt,
  buildVerDisclosedReceipt,
  buildEncryptedNexusDelivery,
  createVerDeliveryTracker,
  createVerService,
  exportVerMachineV1,
  verifyVerifiedEconomicReceipt,
  verFixtureCredential,
  verFixtureSigningSecret,
  VER_FIXTURE_NOW,
  assertVerifiedEconomicReceipt,
  discloseVerReceipt,
  runVerSandboxScenarios,
} from './index.ts';

describe('SFF3-043 NEXUS Verified Economic Receipt', () => {
  it('capability is simulation-only and non-authoritative', () => {
    assert.equal(NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY.environment, 'simulation');
    assert.equal(NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY.verificationReadOnly, true);
  });

  it('golden correlation vector is stable', () => {
    assert.equal(VER_GOLDEN_VECTOR.correlationGraphCommitment, VER_GOLDEN_CORRELATION_COMMITMENT);
  });

  it('verified and partial fixtures verify', () => {
    const credential = verFixtureCredential();
    const secret = verFixtureSigningSecret();
    for (const variant of ['verified', 'partial', 'reconciled'] as const) {
      const receipt = buildVerFixtureReceipt(variant);
      assert.equal(assertVerifiedEconomicReceipt(receipt), true);
      const result = verifyVerifiedEconomicReceipt({
        receipt,
        credential,
        signingSecret: secret,
        nowUtc: VER_FIXTURE_NOW,
      });
      assert.equal(result.valid, true);
    }
  });

  it('tampered amount fails verification', () => {
    const receipt = buildVerFixtureReceipt('verified');
    const tampered = { ...receipt, financialAmount: { ...receipt.financialAmount, amountMinor: '999' } };
    assert.equal(
      verifyVerifiedEconomicReceipt({
        receipt: tampered,
        credential: verFixtureCredential(),
        signingSecret: verFixtureSigningSecret(),
        nowUtc: VER_FIXTURE_NOW,
      }).valid,
      false,
    );
  });

  it('payment submitted is not final settlement', () => {
    const submitted = buildVerFixtureReceipt('payment_submitted');
    assert.equal(submitted.receiptClassification, 'PAYMENT_SUBMITTED');
    assert.notEqual(submitted.settlementClassification, 'VERIFIED_COMPLETE');
  });

  it('duplicate delivery is idempotent', () => {
    const receipt = buildVerFixtureReceipt('verified');
    const tracker = createVerDeliveryTracker();
    const key = 'idem:test';
    const first = buildEncryptedNexusDelivery({
      receipt,
      recipientIdentityRef: 'id:rcpt',
      senderIdentityRef: receipt.issuerIdentityRef,
      deliveredAt: VER_FIXTURE_NOW,
      idempotencyKey: key,
      tracker,
    });
    const second = buildEncryptedNexusDelivery({
      receipt,
      recipientIdentityRef: 'id:rcpt',
      senderIdentityRef: receipt.issuerIdentityRef,
      deliveredAt: VER_FIXTURE_NOW,
      idempotencyKey: key,
      tracker,
    });
    assert.equal(first.financialEffect, false);
    assert.equal(second.duplicate, true);
  });

  it('disclosure scope enforcement', () => {
    const receipt = buildVerFixtureReceipt('verified');
    assert.throws(() =>
      buildVerDisclosedReceipt({
        profile: 'PAYER',
        receipt,
        disclosedAt: VER_FIXTURE_NOW,
        extraRequestedFields: ['settlementCertificateRef'],
      }),
    );
    const auditor = discloseVerReceipt('AUDITOR', receipt, VER_FIXTURE_NOW);
    assert.ok(auditor.disclosedFields.correlationGraphCommitment);
  });

  it('service issues and verifies', () => {
    const service = createVerService();
    const issued = service.issue(
      {
        originalEconomicMessageRef: 'msg:svc',
        commercialAgreementRef: null,
        invoiceRef: 'inv:svc',
        paymentRequestRef: null,
        proofOfEconomicIntentRef: null,
        actionIntentRef: null,
        executionAuthorizationRef: null,
        settlementCapsuleRef: null,
        financialTransactionRef: null,
        settlementCertificateRef: 'asc:svc',
        financialAmount: Object.freeze({ amountMinor: '5000', assetId: 'USD' }),
        receiptClassification: 'SETTLEMENT_VERIFIED',
        settlementClassification: 'VERIFIED_COMPLETE',
        reconciliationClassification: 'COMPLETE',
        deliveryEvidenceRefs: Object.freeze([]),
        issuerIdentityRef: verFixtureSigningSecret().issuerIdentityRef,
        issuerCredentialId: verFixtureSigningSecret().credentialId,
        signingKeyVersion: 'v1',
        createdAt: VER_FIXTURE_NOW,
        commercialTermsHidingCommitment: null,
        amountHidingCommitment: null,
      },
      verFixtureSigningSecret(),
    );
    const verified = service.verify({
      receiptId: issued.receiptId,
      credential: verFixtureCredential(),
      signingSecret: verFixtureSigningSecret(),
      nowUtc: VER_FIXTURE_NOW,
    });
    assert.ok(verified?.valid);
    assert.equal(exportVerMachineV1(issued).exportFormat, 'nexus.ver.machine.v1');
  });

  it('integrated sandbox scenarios pass', () => {
    const { scenarios, mayMutateFinancialState } = runVerSandboxScenarios();
    assert.equal(mayMutateFinancialState, false);
    for (const value of Object.values(scenarios)) {
      assert.equal(value, true);
    }
  });
});