import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createOffRampHarness } from './harness.ts';

describe('SFF3-025 — native off-ramp exchange integration', () => {
  it('scenario A — sell SR and withdraw USD from executed fills', async () => {
    const h = createOffRampHarness();
    const { saleId, withdrawalId } = await h.runScenarioA();
    const sale = h.sales.get(saleId)!;
    const wdr = h.withdrawals.get(withdrawalId)!;
    assert.ok(sale.grossProceedsMinor > 0n);
    assert.notEqual(wdr.intent.authorizationReference, sale.intent.authorizationEvidenceRef);
  });

  it('scenario H — concurrent native reservation', () => {
    const h = createOffRampHarness();
    assert.equal(h.runScenarioH().secondRejected, true);
  });

  it('scenario G — beneficiary substitution', async () => {
    const h = createOffRampHarness();
    const blocked = await h.runScenarioG();
    assert.equal(blocked.reason, 'beneficiary_substitution_detected');
  });
});