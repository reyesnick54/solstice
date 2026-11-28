import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ENVIRONMENT } from '../packages/config/src/flags.ts';
import { evaluateDepositMintGuard } from '../packages/sunrey-chain/src/closed-native-economy/deposit-guards.ts';
import { createProgrammableDepositHarness } from '../packages/sunrey-chain/src/atlas/programmable-deposits/harness.ts';
import { PROGRAMMABLE_DEPOSIT_CAPABILITY_ID } from '../packages/sunrey-chain/src/atlas/programmable-deposits/constants.ts';

describe('SFF3-017 acceptance — ATLAS programmable deposit gateway', () => {
  it('remains simulation-only and does not alter SunRey Coin or MoonRey Coin supply', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    const sr = evaluateDepositMintGuard({
      source: 'FIAT_DEPOSIT',
      nativeAssetId: 'SUNREY_COIN',
      confirmationId: 'pdc-acceptance',
    });
    const mr = evaluateDepositMintGuard({
      source: 'FIAT_DEPOSIT',
      nativeAssetId: 'MOONREY_COIN',
      confirmationId: 'pdc-acceptance',
    });
    assert.equal(sr.mayMintNative, false);
    assert.equal(mr.mayMintNative, false);
    const harness = createProgrammableDepositHarness();
    assert.equal(harness.gateway.liveEnabled, false);
    assert.equal(harness.gateway.canMintNativeAssets, false);
  });

  it('declares canonical capability id', () => {
    assert.equal(PROGRAMMABLE_DEPOSIT_CAPABILITY_ID, 'sunrey-atlas-programmable-deposit-gateway');
  });
});