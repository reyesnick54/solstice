import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import {
  assertAtlasSettlementCertificate,
  buildAscFixtureCertificate,
  verifyAtlasSettlementCertificate,
  ascFixtureCredential,
  ascFixtureSigningSecret,
  ASC_FIXTURE_NOW,
} from '../packages/sunrey-chain/src/atlas/settlement-certificate/index.ts';
import {
  NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY,
  buildVerFixtureReceipt,
  buildVerHumanRepresentation,
  correlateVerEconomicEvidence,
  createVerDeliveryTracker,
  createVerService,
  buildEncryptedNexusDelivery,
  deriveCommercialStateHintFromReceipt,
  discloseVerReceipt,
  exportVerMachineV1,
  runVerSandboxScenarios,
  verifyVerifiedEconomicReceipt,
  verFixtureCredential,
  verFixtureSigningSecret,
  VER_FIXTURE_NOW,
  VER_FIXTURE_AMOUNT_MINOR,
  VER_FIXTURE_ASSET,
  verFixtureEvidenceRefs,
} from '../packages/sovereign-financial-fabric/src/nexus/verified-economic-receipt/index.ts';

describe('SFF3-043 — NEXUS Verified Economic Receipt Protocol', () => {
  it('capability metadata is simulation-only and non-authoritative', () => {
    assert.equal(NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY.reference, 'SFF3-043');
    assert.equal(NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_VERIFIED_ECONOMIC_RECEIPT_CAPABILITY.verificationReadOnly, true);
  });

  it('A — completed invoice payment receipt verifies with ASC correlation', () => {
    const credential = verFixtureCredential();
    const secret = verFixtureSigningSecret();
    const receipt = buildVerFixtureReceipt('verified');
    const asc = buildAscFixtureCertificate('final');
    assert.equal(assertAtlasSettlementCertificate(asc), true);
    const ascValid = verifyAtlasSettlementCertificate({
      certificate: asc,
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
      nowUtc: ASC_FIXTURE_NOW,
    });
    assert.equal(ascValid.valid, true);

    const result = verifyVerifiedEconomicReceipt({
      receipt,
      credential,
      signingSecret: secret,
      nowUtc: VER_FIXTURE_NOW,
      expectedAmountMinor: VER_FIXTURE_AMOUNT_MINOR,
      expectedAssetId: VER_FIXTURE_ASSET,
      settlementCertificateVerifier: {
        verify(input) {
          void input;
          return Object.freeze({ valid: ascValid.valid, reasons: Object.freeze(ascValid.reasons) });
        },
      },
    });
    assert.equal(result.valid, true);
  });

  it('B — partial settlement receipt is not full payment', () => {
    const partial = buildVerFixtureReceipt('partial');
    assert.equal(partial.receiptClassification, 'PARTIALLY_SETTLED');
    assert.equal(partial.settlementClassification, 'PARTIAL');
  });

  it('C — payment acknowledgement cannot claim verified completion', () => {
    const ack = buildVerFixtureReceipt('acknowledgement');
    const submitted = buildVerFixtureReceipt('payment_submitted');
    for (const receipt of [ack, submitted]) {
      assert.notEqual(receipt.settlementClassification, 'VERIFIED_COMPLETE');
    }
  });

  it('D — merchant encrypted delivery produces no financial effect', () => {
    const receipt = buildVerFixtureReceipt('verified');
    const tracker = createVerDeliveryTracker();
    const delivery = buildEncryptedNexusDelivery({
      receipt,
      recipientIdentityRef: 'id:merchant-acme',
      senderIdentityRef: receipt.issuerIdentityRef,
      deliveredAt: VER_FIXTURE_NOW,
      idempotencyKey: 'idem:D',
      tracker,
    });
    assert.match(delivery.envelope.ciphertextRef, /^cipher:nexus:ver:/);
    assert.equal(delivery.financialEffect, false);
  });

  it('E — auditor selective disclosure', () => {
    const receipt = buildVerFixtureReceipt('reconciled');
    const disclosed = discloseVerReceipt('AUDITOR', receipt, VER_FIXTURE_NOW);
    assert.ok(disclosed.disclosedFields.correlationGraphCommitment);
    assert.equal(disclosed.disclosedFields.amountMinor, undefined);
  });

  it('F — modified receipt fails verification', () => {
    const receipt = buildVerFixtureReceipt('verified');
    const tampered = { ...receipt, issuerSignatureHex: 'f'.repeat(64) };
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

  it('G — refund receipt remains in reconstructable history', () => {
    const clock = new FrozenClock(asUtcInstant(VER_FIXTURE_NOW));
    const evidence = new EvidenceVault(clock);
    const service = createVerService({
      seal(kind, payload) {
        return evidence.seal(kind, payload);
      },
    });
    const refs = verFixtureEvidenceRefs();
    const paid = service.issue(
      {
        originalEconomicMessageRef: refs.economicMessageRef,
        commercialAgreementRef: refs.commercialAgreementRef,
        invoiceRef: refs.invoiceRef,
        paymentRequestRef: refs.paymentRequestRef,
        proofOfEconomicIntentRef: refs.proofOfEconomicIntentRef,
        actionIntentRef: refs.actionIntentRef,
        executionAuthorizationRef: refs.executionAuthorizationRef,
        settlementCapsuleRef: refs.settlementCapsuleRef,
        financialTransactionRef: refs.financialTransactionRef,
        settlementCertificateRef: refs.settlementCertificateRef,
        financialAmount: Object.freeze({ amountMinor: VER_FIXTURE_AMOUNT_MINOR, assetId: VER_FIXTURE_ASSET }),
        receiptClassification: 'SETTLEMENT_VERIFIED',
        settlementClassification: 'VERIFIED_COMPLETE',
        reconciliationClassification: 'COMPLETE',
        deliveryEvidenceRefs: refs.deliveryEvidenceRefs,
        issuerIdentityRef: verFixtureSigningSecret().issuerIdentityRef,
        issuerCredentialId: verFixtureSigningSecret().credentialId,
        signingKeyVersion: 'v1',
        createdAt: VER_FIXTURE_NOW,
        commercialTermsHidingCommitment: null,
        amountHidingCommitment: null,
        evidenceRefs: refs,
      },
      verFixtureSigningSecret(),
    );
    const refunded = service.issue(
      {
        originalEconomicMessageRef: refs.economicMessageRef,
        commercialAgreementRef: refs.commercialAgreementRef,
        invoiceRef: refs.invoiceRef,
        paymentRequestRef: refs.paymentRequestRef,
        proofOfEconomicIntentRef: refs.proofOfEconomicIntentRef,
        actionIntentRef: refs.actionIntentRef,
        executionAuthorizationRef: refs.executionAuthorizationRef,
        settlementCapsuleRef: refs.settlementCapsuleRef,
        financialTransactionRef: refs.financialTransactionRef,
        settlementCertificateRef: refs.settlementCertificateRef,
        financialAmount: Object.freeze({ amountMinor: VER_FIXTURE_AMOUNT_MINOR, assetId: VER_FIXTURE_ASSET }),
        receiptClassification: 'REFUNDED',
        settlementClassification: 'REFUNDED',
        reconciliationClassification: 'COMPLETE',
        deliveryEvidenceRefs: refs.deliveryEvidenceRefs,
        issuerIdentityRef: verFixtureSigningSecret().issuerIdentityRef,
        issuerCredentialId: verFixtureSigningSecret().credentialId,
        signingKeyVersion: 'v1',
        createdAt: VER_FIXTURE_NOW,
        commercialTermsHidingCommitment: null,
        amountHidingCommitment: null,
        evidenceRefs: refs,
      },
      verFixtureSigningSecret(),
    );
    const history = service.store.historyFor(paid.correlationGraphCommitment);
    assert.ok(history.length >= 2);
    assert.equal(refunded.receiptClassification, 'REFUNDED');
    assert.ok(evidence.list().some((row) => row.kind === 'NEXUS_VERIFIED_ECONOMIC_RECEIPT'));
  });

  it('H — offline verification is explicit', () => {
    const receipt = buildVerFixtureReceipt('verified');
    const result = verifyVerifiedEconomicReceipt({
      receipt,
      credential: verFixtureCredential(),
      signingSecret: verFixtureSigningSecret(),
      nowUtc: VER_FIXTURE_NOW,
      chainAvailable: false,
      offlineMode: true,
    });
    assert.equal(result.offlineScope, 'SIGNATURE_AND_COMMITMENTS_ONLY');
    assert.equal(result.valid, true);
  });

  it('I — duplicate relays do not multiply confirmations', () => {
    const receipt = buildVerFixtureReceipt('verified');
    const tracker = createVerDeliveryTracker();
    const key = 'idem:I';
    buildEncryptedNexusDelivery({
      receipt,
      recipientIdentityRef: 'id:r1',
      senderIdentityRef: receipt.issuerIdentityRef,
      deliveredAt: VER_FIXTURE_NOW,
      idempotencyKey: key,
      tracker,
    });
    const dup = buildEncryptedNexusDelivery({
      receipt,
      recipientIdentityRef: 'id:r2',
      senderIdentityRef: receipt.issuerIdentityRef,
      deliveredAt: VER_FIXTURE_NOW,
      idempotencyKey: key,
      tracker,
    });
    assert.equal(dup.duplicate, true);
    assert.equal(tracker.listByReceipt(receipt.receiptId).length, 1);
  });

  it('correlation graph and commercial state hints bind PEI and ASC refs', () => {
    const graph = correlateVerEconomicEvidence({
      economicMessageId: 'msg:corr',
      commercialAgreementRef: 'agr:1',
      invoiceRef: 'inv:1',
      paymentRequestRef: 'pay:1',
      proofOfEconomicIntentId: 'pei:1',
      actionIntentId: 'intent:1',
      executionAuthorityDigest: 'ea:1',
      financialReservationId: 'res:1',
      settlementCapsuleId: 'esc:1',
      financialTransactionRef: 'txn:1',
      settlementCertificateId: 'asc:1',
      deliveryEvidenceRefs: Object.freeze([]),
      reconciliationEvidenceRefs: Object.freeze([]),
      evidenceVaultRefs: Object.freeze([]),
    });
    assert.ok(graph.length > 20);
    const hint = deriveCommercialStateHintFromReceipt({
      receiptClassification: 'SETTLEMENT_VERIFIED',
      settlementCertificateRef: 'asc:1',
      correlationGraphCommitment: graph,
    });
    assert.equal(hint.invoicePaymentState, 'PAID');
  });

  it('machine export and human representation derive from verified data', () => {
    const receipt = buildVerFixtureReceipt('reconciled');
    const exp = exportVerMachineV1(receipt);
    const human = buildVerHumanRepresentation(receipt, true, false, VER_FIXTURE_NOW);
    assert.equal(exp.exportFormat, 'nexus.ver.machine.v1');
    assert.equal(human.verificationStatus, 'VERIFIED');
  });

  it('sandbox scenarios A–J', () => {
    const { scenarios, mayMutateFinancialState } = runVerSandboxScenarios();
    assert.equal(mayMutateFinancialState, false);
    for (const [key, ok] of Object.entries(scenarios)) {
      assert.equal(ok, true, key);
    }
  });
});