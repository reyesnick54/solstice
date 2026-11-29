import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../../../config/src/flags.ts';
import {
  PRISM_INTERNATIONAL_PAYMENTS_CAPABILITY,
  PRISM_INTERNATIONAL_PAYMENTS_POSTURE,
  createInternationalPaymentCorridorRegistry,
  runPrismInternationalPaymentScenarioSuite,
} from './index.ts';

describe('prism-international-payments unit', () => {
  it('simulation posture', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(PRISM_INTERNATIONAL_PAYMENTS_CAPABILITY.mayPostLedger, false);
    assert.equal(PRISM_INTERNATIONAL_PAYMENTS_POSTURE.heliosGrantsExecutionAuthority, false);
  });

  it('corridor manifests are jurisdiction-specific', () => {
    const registry = createInternationalPaymentCorridorRegistry();
    const usSa = registry.corridors.find((c) => c.corridorId === 'US-SA-USD-SAR');
    assert.ok(usSa);
    assert.ok(
      usSa!.capabilityManifests.every(
        (m) => m.originJurisdiction === 'US' && m.destinationJurisdiction === 'SA',
      ),
    );
  });
});

describe('prism-international-payments scenarios', () => {
  it('A–J', async () => {
    const report = await runPrismInternationalPaymentScenarioSuite();
    for (const row of report.scenarios) {
      if (!row.passed) {
        assert.fail(`${row.id}: ${row.detail}`);
      }
    }
    assert.equal(report.allPassed, true);
  });
});