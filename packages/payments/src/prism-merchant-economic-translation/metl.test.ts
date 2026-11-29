import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PRISM_METL_CAPABILITY, PRISM_METL_POSTURE } from './constants.ts';
import { runPrismMetlScenarioSuite } from './scenarios.ts';

describe('prism-merchant-economic-translation', () => {
  it('keeps simulation posture', () => {
    assert.equal(PRISM_METL_CAPABILITY.environment, 'simulation');
    assert.equal(PRISM_METL_CAPABILITY.mayPostLedger, false);
    assert.equal(PRISM_METL_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(PRISM_METL_POSTURE.accessV1EconomicsUnchanged, true);
    assert.equal(PRISM_METL_POSTURE.heliosMayAuthorizePurchases, false);
  });

  it('runs scenarios A–J', () => {
    const results = runPrismMetlScenarioSuite();
    assert.equal(results.length, 10);
    for (const row of results) {
      assert.equal(row.passed, true, `scenario ${row.scenarioId}: ${row.detail}`);
    }
  });
});