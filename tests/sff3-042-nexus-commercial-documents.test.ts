import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY,
  NexusCommercialDocumentsSdk,
  runPcdSimulationScenarios,
  bindPaymentRequestToPrismQuotation,
  heliosSummarizeInvoice,
  buildFixtureInvoiceInput,
  buildFixturePaymentRequestInput,
  pcdFixtureCredential,
  signEconomicInvoice,
} from '../packages/sovereign-financial-fabric/src/nexus/commercial-documents/index.ts';

describe('SFF3-042 — NEXUS Programmable Commercial Document Protocol', () => {
  it('documents protocol without competing nexus packages', () => {
    assert.equal(existsSync('docs/nexus/sff3-042-nexus-commercial-documents.md'), true);
    assert.equal(existsSync('docs/architecture/chunks/sff3-042-nexus-commercial-documents.json'), true);
    assert.equal(existsSync('packages/nexus-invoices'), false);
    assert.equal(
      existsSync('packages/sovereign-financial-fabric/src/nexus/commercial-documents/index.ts'),
      true,
    );
  });

  it('capability is simulation-only and non-authoritative', () => {
    assert.equal(NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY.reference, 'SFF3-042');
    assert.equal(NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY.mayPostJournal, false);
    assert.equal(NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY.mayClaimLegalEnforceability, false);
  });

  it('Helios advisory cannot create obligations', () => {
    const invoice = signEconomicInvoice(buildFixtureInvoiceInput(), pcdFixtureCredential());
    const advisory = heliosSummarizeInvoice(invoice);
    assert.equal(advisory.createsObligation, false);
    assert.equal(advisory.executesPayment, false);
  });

  it('SDK exposes simulation scenarios', () => {
    const failed = NexusCommercialDocumentsSdk.runSimulationScenarios().filter((r) => !r.passed);
    assert.deepEqual(failed, []);
  });

  it('passes simulation scenarios A–L', () => {
    const failed = runPcdSimulationScenarios().filter((row) => !row.passed);
    assert.deepEqual(failed, []);
  });

  it('PRISM quotation binding rejects amount mismatch', () => {
    const service = NexusCommercialDocumentsSdk.createService();
    const request = service.issuePaymentRequest(
      buildFixturePaymentRequestInput({ amountMinor: '1' }),
      pcdFixtureCredential(),
    );
    const bind = bindPaymentRequestToPrismQuotation(request, {
      quotationRef: 'prism-quote:sim-001',
      amountMinor: '27000',
      currency: 'USD',
      expiresAt: '2026-12-31T10:00:00.000Z',
    });
    assert.equal(bind.ok, false);
  });
});