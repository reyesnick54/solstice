import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { PRISM_NATIVE_OFF_RAMP_CAPABILITY } from '../packages/payments/src/prism-native-off-ramp/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-025 acceptance — PRISM native asset fiat off-ramp', () => {
  it('keeps simulation posture and documentation', () => {
    assert.equal(PRISM_NATIVE_OFF_RAMP_CAPABILITY.productionActive, false);
    assert.equal(PRISM_NATIVE_OFF_RAMP_CAPABILITY.liveConnectivityEnabled, false);
    assert.equal(PRISM_NATIVE_OFF_RAMP_CAPABILITY.mayMintNativeAssets, false);
    assert.equal(PRISM_NATIVE_OFF_RAMP_CAPABILITY.fixedRedemptionObligation, false);
    assert.equal(existsSync(join(ROOT, 'docs/payments/sff3-025-prism-native-asset-fiat-off-ramp.md')), true);
    assert.equal(existsSync(join(ROOT, 'docs/architecture/chunks/sff3-025-prism-native-asset-fiat-off-ramp.json')), true);
    assert.equal(existsSync(join(ROOT, 'packages/payments/src/prism-native-off-ramp/index.ts')), true);
    assert.equal(existsSync(join(ROOT, 'packages/sunrey-exchange/src/prism-off-ramp/alpha-port.ts')), true);
    assert.equal(existsSync(join(ROOT, 'packages/prism')), false);
  });
});