import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PRISM_NATIVE_ASSET_ONRAMP_CAPABILITY, runOnRampSimulationScenarios } from '../packages/payments/src/prism-native-asset-onramp/index.ts';

describe('SFF3-024 acceptance — PRISM Native Asset Fiat On-Ramp', () => {
  it('keeps simulation posture and closed-native purchase policy', () => {
    assert.equal(PRISM_NATIVE_ASSET_ONRAMP_CAPABILITY.environment, 'simulation');
    assert.equal(PRISM_NATIVE_ASSET_ONRAMP_CAPABILITY.mayMintNative, false);
    assert.equal(PRISM_NATIVE_ASSET_ONRAMP_CAPABILITY.productionActivated, false);
  });

  it('passes scenarios A–I', () => {
    for (const row of runOnRampSimulationScenarios()) {
      assert.equal(row.ok, true, `${row.scenario}: ${row.detail}`);
    }
  });
});