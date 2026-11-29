import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY,
  computeInvoiceTotals,
  runPcdSimulationScenarios,
  buildFixtureInvoiceInput,
  pcdFixtureCredential,
  signEconomicInvoice,
} from './index.ts';

describe('NEXUS Commercial Documents (SFF3-042)', () => {
  it('simulation posture: no financial authority', () => {
    assert.equal(NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY.environment, 'simulation');
    assert.equal(NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY.heliosMayCreateObligations, false);
  });

  it('invoice totals are deterministic', () => {
    const input = buildFixtureInvoiceInput();
    const totals = computeInvoiceTotals(input.currency, input.lineItems, input.taxes, input.discounts);
    assert.equal(totals.totalPayableMinor, input.totalPayableMinor);
  });

  it('signed invoice is frozen', () => {
    const invoice = signEconomicInvoice(buildFixtureInvoiceInput(), pcdFixtureCredential());
    assert.equal(Object.isFrozen(invoice), true);
    assert.equal(invoice.isNotExecutionAuthority, true);
  });

  it('simulation scenarios A–L pass', () => {
    const failed = runPcdSimulationScenarios().filter((row) => !row.passed);
    assert.deepEqual(failed, []);
  });
});