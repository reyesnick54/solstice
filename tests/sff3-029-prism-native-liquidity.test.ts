import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { ENVIRONMENT, LIVE_EXCHANGE_ENABLED } from '../packages/config/src/flags.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import {
  PRISM_NATIVE_LIQUIDITY_CAPABILITY,
  PRISM_NATIVE_LIQUIDITY_SIM_NOW,
  PRODUCTION_MARKET_MAKING_ENABLED,
  runPrismNativeLiquiditySimulationSuite,
} from '../packages/sunrey-exchange/src/prism-native-liquidity/index.ts';

describe('SFF3-029 acceptance — PRISM native asset liquidity', () => {
  it('simulation posture and production market making remain disabled', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_EXCHANGE_ENABLED, false);
    assert.equal(PRODUCTION_MARKET_MAKING_ENABLED, false);
    assert.equal(PRISM_NATIVE_LIQUIDITY_CAPABILITY, 'sunrey-prism-native-liquidity');
  });

  it('executes simulation scenarios A–K with evidence sealing', async () => {
    const clock = new FrozenClock(asUtcInstant(PRISM_NATIVE_LIQUIDITY_SIM_NOW));
    const evidence = new EvidenceVault(clock);
    const reports = await runPrismNativeLiquiditySimulationSuite(evidence);
    assert.equal(reports.length, 11);
    for (const report of reports) {
      assert.equal(report.passed, true, `scenario ${report.scenarioId}`);
    }
    assert.ok(evidence.list().some((row) => row.kind === 'PRISM_NATIVE_LIQUIDITY_SIMULATION'));
    assert.ok(evidence.list().some((row) => row.kind === 'PRISM_NATIVE_LIQUIDITY_ATLAS'));
  });
});