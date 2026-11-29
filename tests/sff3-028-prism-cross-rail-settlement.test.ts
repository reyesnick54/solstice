/**
 * SFF3-028 acceptance — PRISM cross-rail settlement and verified funding finality.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  PRISM_CROSS_RAIL_SETTLEMENT_CAPABILITY,
  PRISM_CROSS_RAIL_SETTLEMENT_POSTURE,
  createRailFinalityRegistry,
  runCrossRailChaosSuite,
  runPrismCrossRailScenarioSuite,
  OBSERVED_FINALITY_CLASSIFICATIONS,
} from '../packages/payments/src/prism-cross-rail-settlement/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-028 acceptance — PRISM cross-rail settlement', () => {
  it('1. simulation posture and documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(PRISM_CROSS_RAIL_SETTLEMENT_CAPABILITY.productionActivated, false);
    assert.equal(PRISM_CROSS_RAIL_SETTLEMENT_CAPABILITY.mayPostLedger, false);
    assert.equal(PRISM_CROSS_RAIL_SETTLEMENT_POSTURE.providerAckIsLedgerAuthority, false);
    assert.equal(
      existsSync(join(ROOT, 'docs/payments/sff3-028-prism-cross-rail-settlement.md')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-028-prism-cross-rail-settlement.json')),
      true,
    );
  });

  it('2. finality classifications remain distinct', () => {
    assert.ok(OBSERVED_FINALITY_CLASSIFICATIONS.includes('TECHNICAL_TRANSACTION_ACCEPTANCE'));
    assert.ok(OBSERVED_FINALITY_CLASSIFICATIONS.includes('ACCOUNTING_RECONCILIATION'));
    assert.notEqual(OBSERVED_FINALITY_CLASSIFICATIONS.indexOf('PROVIDER_CONFIRMATION'), -1);
  });

  it('3. versioned rail finality profiles bind to universal rail registry', () => {
    const registry = createRailFinalityRegistry();
    assert.equal(registry.schemaVersion, 'prism.rail-finality-profile.v1');
    assert.ok(registry.profiles.some((row) => row.railId === 'prism-sim-stablecoin-fiat-bridge'));
  });

  it('4. simulation scenarios A–J and chaos idempotency', async () => {
    const scenarios = await runPrismCrossRailScenarioSuite();
    assert.equal(scenarios.allPassed, true);
    const chaos = await runCrossRailChaosSuite();
    assert.equal(chaos.allPassed, true);
    assert.equal(chaos.idempotencyStable, true);
    assert.equal(chaos.duplicateRecoverySafe, true);
  });
});