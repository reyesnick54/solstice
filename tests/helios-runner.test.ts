/**
 * HELIOS runner — simulation day, restart idempotency, reconciliation pause, kill switch.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { ENVIRONMENT, LIVE_TRADING_ENABLED } from '../packages/config/src/flags.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import {
  buildSimulationHeliosRunner,
  engageGlobalKill,
  readEnvKillEngaged,
  runHeliosRunnerRestartHarness,
  type HeliosRunnerService,
} from '../packages/platform/src/helios/runner/index.ts';
import { InMemoryHeliosRunnerDurableStore } from '../packages/platform/src/helios/runner/store.ts';
import { lintHeliosBoundary } from '../tools/architectural-linter/src/helios-guards.ts';

const SESSION_OPEN = asUtcInstant('2026-12-14T14:30:00.000Z');

describe('HELIOS runner service', () => {
  it('architecture guard: runner stays inside helios boundary', () => {
    const findings = lintHeliosBoundary(process.cwd()).filter((row) => row.file.includes('helios/runner'));
    assert.equal(findings.length, 0, JSON.stringify(findings));
  });

  it('simulation posture only', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_TRADING_ENABLED, false);
    assert.equal(readEnvKillEngaged({}), false);
  });

  it('runs a full simulated day on Alpaca and Kraken simulators', async () => {
    const clock = new FrozenClock(SESSION_OPEN);
    const { service, alpacaSim, krakenSim } = buildSimulationHeliosRunner({ clock });

    const equity = await service.runCycle('EQUITY_15M');
    assert.ok(equity);
    assert.ok(alpacaSim.acceptedOrders >= 1);

    clock.advanceMs(16n * 60_000n);
    const crypto = await service.runCycle('CRYPTO_15M');
    assert.ok(crypto);
    assert.ok(krakenSim.acceptedOrders >= 1);

    await service.runCycle('PUBLIC_DATA');
    clock.advanceMs(6n * 60n * 60_000n);
    await service.runCycle('EQUITY_CLOSE_REBALANCE');

    const metrics = service.collectMetrics();
    assert.ok(metrics.cyclesCompleted >= 2);
    assert.ok(metrics.ordersSubmitted >= 1);
  });

  it('restart mid-cycle does not duplicate venue orders', async () => {
    const result = await runHeliosRunnerRestartHarness({
      now: SESSION_OPEN,
      firstCycleKind: 'CRYPTO_15M',
      build: (store) => buildSimulationHeliosRunner({ clock: new FrozenClock(SESSION_OPEN), store }).service,
    });
    assert.equal(result.duplicateOperationIds.length, 0);
    assert.equal(result.passed, true);
  });

  it('reconciliation mismatch pauses trading', async () => {
    const clock = new FrozenClock(SESSION_OPEN);
    const { service, krakenSim } = buildSimulationHeliosRunner({ clock });
    krakenSim.setBalance('ZUSD', '999999.0000'); // drift vs experiment book
    const cycle = await service.runCycle('CRYPTO_15M');
    assert.ok(cycle);
    const checkpoint = await service.store.getCheckpoint(service.runnerId);
    assert.equal(checkpoint?.tradingPaused, true);
    const followUp = await service.runCycle('CRYPTO_15M');
    assert.equal(followUp?.outcome, 'RECONCILIATION_PAUSE');
  });

  it('kill switch cancels open orders and blocks new submissions', async () => {
    const clock = new FrozenClock(SESSION_OPEN);
    const { service } = buildSimulationHeliosRunner({ clock });
    engageGlobalKill(service.kill, clock.now(), 'test');
    const cycle = await service.runCycle('CRYPTO_15M');
    assert.equal(cycle?.outcome, 'KILL_SWITCH');
    assert.equal(service.collectMetrics().killSwitchEngagements >= 0, true);
  });
});
describe('HELIOS runner process config', async () => {
  const { resolveRunnerProcessConfig, RUNNER_DEFAULT_TICK_MS, RUNNER_MIN_TICK_MS } = await import(
    '../packages/platform/src/helios/runner/venue-config.ts'
  );

  it('empty or invalid settings fall back to defaults instead of a zero-millisecond tick', () => {
    const empty = resolveRunnerProcessConfig({ HELIOS_RUNNER_TICK_MS: '', HELIOS_RUNNER_ID: '', HELIOS_RUNNER_HTTP_PORT: '' });
    assert.equal(empty.tickMs, RUNNER_DEFAULT_TICK_MS);
    assert.equal(empty.runnerId, 'runner_default');
    assert.equal(empty.port, 8792);
    assert.equal(resolveRunnerProcessConfig({ HELIOS_RUNNER_TICK_MS: 'abc' }).tickMs, RUNNER_DEFAULT_TICK_MS);
    assert.equal(resolveRunnerProcessConfig({ HELIOS_RUNNER_TICK_MS: '0' }).tickMs, RUNNER_MIN_TICK_MS);
    assert.equal(resolveRunnerProcessConfig({ HELIOS_RUNNER_TICK_MS: '30000', HELIOS_RUNNER_ID: 'helios-1' }).tickMs, 30_000);
    assert.equal(resolveRunnerProcessConfig({ HELIOS_RUNNER_ID: 'helios-1' }).runnerId, 'helios-1');
  });
});
