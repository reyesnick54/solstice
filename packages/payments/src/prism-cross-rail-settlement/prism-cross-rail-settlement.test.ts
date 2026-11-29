import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../../../config/src/flags.ts';
import { PRISM_CROSS_RAIL_SETTLEMENT_POSTURE } from './constants.ts';
import { OBSERVED_FINALITY_CLASSIFICATIONS } from './taxonomy.ts';
import { createRailFinalityRegistry } from './rail-finality-registry.ts';
import { runCrossRailChaosSuite } from './chaos.ts';
import { runPrismCrossRailScenarioSuite } from './scenarios.ts';

describe('SFF3-028 PRISM cross-rail settlement unit', () => {
  it('keeps simulation posture', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(PRISM_CROSS_RAIL_SETTLEMENT_POSTURE.productionActive, false);
    assert.equal(PRISM_CROSS_RAIL_SETTLEMENT_POSTURE.providerAckIsLedgerAuthority, false);
    assert.equal(PRISM_CROSS_RAIL_SETTLEMENT_POSTURE.collapsesFinalityClassifications, false);
  });

  it('exposes distinct finality classifications', () => {
    assert.ok(OBSERVED_FINALITY_CLASSIFICATIONS.length >= 8);
    const set = new Set(OBSERVED_FINALITY_CLASSIFICATIONS);
    assert.equal(set.size, OBSERVED_FINALITY_CLASSIFICATIONS.length);
  });

  it('versioned rail finality profiles cover simulation rails', () => {
    const registry = createRailFinalityRegistry();
    assert.ok(registry.profiles.length >= 5);
    const card = registry.profiles.find((row) => row.railId === 'prism-sim-card-funding');
    assert.ok(card?.chargebackExposure);
  });

  it('chaos suite passes', async () => {
    const report = await runCrossRailChaosSuite();
    assert.equal(report.allPassed, true);
  });

  it('simulation scenarios A–J pass', async () => {
    const report = await runPrismCrossRailScenarioSuite();
    assert.equal(report.allPassed, true);
    assert.equal(report.scenarios.length, 10);
  });
});