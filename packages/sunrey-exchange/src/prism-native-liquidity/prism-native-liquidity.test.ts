import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_EXCHANGE_ENABLED } from '../../../config/src/flags.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { SUNREY_MOONREY_MARKET_ID } from '../ids.ts';
import { MarketOperationsEngine } from '../ops/engine.ts';
import {
  PrismNativeLiquidityEngine,
  PRODUCTION_MARKET_MAKING_ENABLED,
  approvedNativeMarketConfigurations,
  mandateContainsForbiddenPriceTarget,
  runPrismNativeLiquiditySimulationSuite,
  simulationLiquidityProvider,
  simulationMarketMakerMandate,
  validateMarketMakerMandate,
} from './index.ts';

const NOW = asUtcInstant('2026-11-28T12:00:00.000Z');

describe('SFF3-029 PRISM native liquidity engine', () => {
  it('keeps simulation posture', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_EXCHANGE_ENABLED, false);
    assert.equal(PRODUCTION_MARKET_MAKING_ENABLED, false);
  });

  it('admits only approved SR/MR markets', () => {
    const markets = approvedNativeMarketConfigurations();
    assert.ok(markets.length >= 1);
    assert.ok(markets.every((m) => m.governanceApprovals.length > 0));
  });

  it('rejects unauthorized price appreciation mandate fields', () => {
    const mandate = simulationMarketMakerMandate('lp_test');
    assert.equal(validateMarketMakerMandate(mandate).ok, true);
    assert.equal(
      mandateContainsForbiddenPriceTarget({ ...mandate, priceAppreciationTargetBps: 100 } as never),
      true,
    );
  });

  it('survives persistence round-trip', () => {
    const engine = new PrismNativeLiquidityEngine();
    const provider = simulationLiquidityProvider('lp_persist');
    engine.registry.registerProvider(provider);
    engine.registry.registerMandate(simulationMarketMakerMandate('lp_persist'));
    const snap = engine.persist();
    const engine2 = new PrismNativeLiquidityEngine();
    engine2.restore(snap);
    engine2.registry.registerProvider(provider);
    assert.equal(snap.providerIds.length, 1);
    assert.equal(engine2.registry.providers.size, 1);
  });

  it('builds executable liquidity state from ops book', () => {
    const ops = new MarketOperationsEngine({ now: NOW });
    const lp = ops.registerParticipant({ participantId: 'lp_state', reservation: 10_000_000_000n });
    const session = ops.openTradingSession(lp.credential, NOW);
    const mm = ops.designateMarketMaker({ participantId: 'lp_state', accountId: lp.accountId });
    ops.transitionMarket({
      marketId: SUNREY_MOONREY_MARKET_ID,
      state: 'PREOPEN',
      actorKind: 'POLICY',
      reason: 'test_two_sided',
      now: NOW,
    });
    ops.submitQuote({
      session,
      maker: mm,
      inboundSeq: 1n,
      bidPriceUnits: 2_400_000n,
      bidQuantity: 3n,
      askPriceUnits: 2_410_000n,
      askQuantity: 3n,
      now: NOW,
    });
    ops.transitionMarket({
      marketId: SUNREY_MOONREY_MARKET_ID,
      state: 'OPEN',
      actorKind: 'POLICY',
      reason: 'test_two_sided_open',
      now: NOW,
    });
    const engine = new PrismNativeLiquidityEngine();
    engine.registerMakerAccount(lp.accountId);
    const state = engine.marketState({ ops, marketId: SUNREY_MOONREY_MARKET_ID, at: NOW });
    assert.ok(state.executableBidDepth > 0n);
    assert.ok(state.executableAskDepth > 0n);
    assert.ok(state.bestBid !== null && state.bestAsk !== null);
  });

  it('runs simulation scenarios A–K', async () => {
    const reports = await runPrismNativeLiquiditySimulationSuite();
    assert.equal(reports.length, 11);
    for (const report of reports) {
      assert.equal(report.passed, true, `scenario ${report.scenarioId}: ${report.detail}`);
    }
  });
});