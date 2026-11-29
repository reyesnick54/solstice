import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PRISM_NATIVE_ASSET_ONRAMP_CAPABILITY } from './capability.ts';
import { runOnRampSimulationScenarios } from './scenarios.ts';
import { createNativeOnRampOrchestrator } from './orchestrator.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';

describe('SFF3-024 PRISM native asset fiat on-ramp', () => {
  it('keeps simulation posture', () => {
    assert.equal(PRISM_NATIVE_ASSET_ONRAMP_CAPABILITY.environment, 'simulation');
    assert.equal(PRISM_NATIVE_ASSET_ONRAMP_CAPABILITY.mayMintNative, false);
    assert.equal(PRISM_NATIVE_ASSET_ONRAMP_CAPABILITY.mayActivateLiveProviders, false);
  });

  it('separates funding credit from native delivery', () => {
    const orch = createNativeOnRampOrchestrator();
    const now = asUtcInstant('2026-11-28T12:00:00.000Z');
    const funding = orch.requestFunding({
      customerId: 'cust_sep',
      path: 'FIAT_ACCOUNT_BALANCE',
      currency: 'USD',
      amountMinor: 2_000n,
      idempotencyKey: 'idem_sep_fund_only',
      now,
    });
    assert.ok(!('code' in funding));
    orch.advanceFunding(funding.fundingId, 'CREDIT_FIAT', now);
    const bal = orch.ledgerForCustomer('cust_sep', 'USD').balance();
    assert.ok(bal.confirmedMinor > 0n);
    const intent = orch.createPurchaseIntent({
      customerId: 'cust_sep',
      fundingSource: 'FIAT_ACCOUNT_BALANCE',
      currency: 'USD',
      amountMinor: 500n,
      targetNativeAsset: 'SUNREY',
      walletRef: 'w',
      idempotencyKey: 'idem_sep_pur_only',
      now,
    });
    assert.ok(!('code' in intent));
    assert.equal(intent.nativeDeliveredQuantity, 0n);
    assert.equal(intent.mintsNative, false);
  });

  it('runs acceptance simulation scenarios A–I', () => {
    const outcomes = runOnRampSimulationScenarios();
    assert.equal(outcomes.length, 9);
    for (const row of outcomes) {
      assert.equal(row.ok, true, `${row.scenario}: ${row.detail}`);
    }
  });

  it('restores purchase state after restart', () => {
    const orch = createNativeOnRampOrchestrator();
    const now = asUtcInstant('2026-11-28T12:00:00.000Z');
    const intent = orch.createPurchaseIntent({
      customerId: 'cust_restart',
      fundingSource: 'FIAT_ACCOUNT_BALANCE',
      currency: 'USD',
      amountMinor: 1_000n,
      targetNativeAsset: 'MOONREY',
      walletRef: 'w_restart',
      idempotencyKey: 'idem_restart_purchase_state',
      now,
    });
    assert.ok(!('code' in intent));
    const snap = orch.store.snapshot();
    const reloaded = createNativeOnRampOrchestrator();
    reloaded.store.restore(snap);
    assert.equal(reloaded.getPurchase(intent.purchaseId)?.purchaseId, intent.purchaseId);
  });
});