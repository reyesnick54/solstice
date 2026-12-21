import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  runSkyreyExchangeAttackBattery,
  runSkyreyExchangeRehearsal,
} from './skyrey-wave3-exchange-rehearsal-lib.ts';

describe('SkyRey Wave 3 exchange testnet rehearsal (repository)', () => {
  const seed = 0xc0def00dn;

  it('runs the full rehearsal with reconciled state', () => {
    const report = runSkyreyExchangeRehearsal(seed);
    assert.equal(report.label, 'ENGINEERING_SIMULATION_TEST_COINS');
    assert.equal(report.epochsProcessed, 4);
    assert.equal(report.marketsTraded.length, 3);
    assert.equal(report.settlementBatches, 3);
    assert.equal(report.uniformValidatorRoots, true);
    assert.equal(report.exchangeChainReconciled, true);
    assert.equal(report.skyreySupplyIdentityHolds, true);
    assert.ok(report.releasedSkyreyMinor > 0n);
    assert.ok(report.custodyDepositedMinor > 0n);
    assert.ok(report.explorerNativeAssets.includes('SkyRey Coin'));
  });

  it('is deterministic for the same seed', () => {
    const a = runSkyreyExchangeRehearsal(seed);
    const b = runSkyreyExchangeRehearsal(seed);
    assert.deepEqual(a.marketsTraded, b.marketsTraded);
    assert.equal(a.releasedSkyreyMinor, b.releasedSkyreyMinor);
    assert.equal(a.withdrawnMinor, b.withdrawnMinor);
    assert.equal(a.settlementBatches, b.settlementBatches);
  });

  it('rejects known abuse cases end to end', () => {
    for (const row of runSkyreyExchangeAttackBattery()) {
      assert.equal(row.rejected, true, row.name);
    }
  });
});