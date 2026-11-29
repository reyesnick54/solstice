import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  PRISM_INTERNATIONAL_PAYMENTS_CAPABILITY,
  PRISM_INTERNATIONAL_PAYMENTS_POSTURE,
  INTERNATIONAL_SIMULATOR_DISCLAIMER,
  runPrismInternationalPaymentScenarioSuite,
} from '../packages/payments/src/prism-international-payments/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-032 acceptance — PRISM international payments', () => {
  it('simulation posture and documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(PRISM_INTERNATIONAL_PAYMENTS_CAPABILITY.productionActivated, false);
    assert.equal(PRISM_INTERNATIONAL_PAYMENTS_CAPABILITY.mayPostLedger, false);
    assert.equal(PRISM_INTERNATIONAL_PAYMENTS_POSTURE.externalStablecoinIsNativeLedger, false);
    assert.equal(PRISM_INTERNATIONAL_PAYMENTS_CAPABILITY.mayHoldNativeStablecoin, false);
    assert.ok(INTERNATIONAL_SIMULATOR_DISCLAIMER.includes('simulation'));
    assert.equal(existsSync(join(ROOT, 'docs/payments/sff3-032-prism-international-payments.md')), true);
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-032-prism-international-payments.json')),
      true,
    );
  });

  it('simulation scenarios A–J', async () => {
    const report = await runPrismInternationalPaymentScenarioSuite();
    assert.equal(report.allPassed, true, JSON.stringify(report.scenarios.filter((s) => !s.passed)));
  });
});