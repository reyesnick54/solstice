/**
 * HELIOS production rule-based strategies — capsules, signals, overlay, cash sweep, historical books.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { systemClock } from '@solstice/config';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { StrategyCapsuleService, StrategyLabStore } from '@solstice/strategy-lab';
import {
  assertFrozenParametersUnchanged,
  assertRuntimeParametersMatch,
  backtestProductionRuleOnH12,
  buildAllProductionRuleCapsules,
  cashSweepReleasePriorityRank,
  evaluateCashSweep,
  evaluateCryptoMomentumBreakout,
  evaluateMultiAssetTrend,
  evaluateSectorRotation,
  HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
  HELIOS_PR_MULTI_ASSET_TREND_V1,
  HELIOS_PR_RULE_VERSION,
  parameterFingerprintFor,
  PR_CRYPTO_BREAKOUT_PARAMS,
  registerProductionRuleCapsules,
  synthesizeH12DailyHistory,
  trendReturnBps,
  type DailyBar,
} from '@solstice/strategy-lab';

import {
  applyOverlayToProposal,
  cappedDeploymentMinor,
  produceProductionRuleProposals,
} from '../packages/platform/src/helios/rule-strategies/index.ts';
import { buildProductionRuleProposal } from '../packages/strategy-lab/src/production-rules/proposals.ts';

const NOW = asUtcInstant('2025-06-01T16:00:00.000Z');

function risingBars(instrumentId: string, count: number): DailyBar[] {
  const base = synthesizeH12DailyHistory({ instrumentId, barCount: count, seed: 3 });
  return base.map((b, i) =>
    Object.freeze({
      ...b,
      closeMinor: 10_000n + BigInt(i * 50),
      highMinor: 10_050n + BigInt(i * 50),
      lowMinor: 9_950n + BigInt(i * 50),
    }),
  );
}

describe('HELIOS production rule strategies', () => {
  it('registers six frozen strategy capsules', () => {
    const store = new StrategyLabStore();
    const capsuleService = new StrategyCapsuleService({ clock: systemClock, store });
    const snap = registerProductionRuleCapsules({
      capsuleService,
      createdAt: NOW,
      createdBy: 'test',
    });
    assert.equal(snap.capsules.length, 6);
    for (const c of snap.capsules) {
      assert.equal(c.frozen, true);
      assert.equal(c.material.modelDependencies.deterministicRuleVersion, HELIOS_PR_RULE_VERSION);
    }
    const built = buildAllProductionRuleCapsules(NOW, 'test');
    assert.equal(built.length, 6);
  });

  it('enforces frozen parameters at runtime', () => {
    const fp = parameterFingerprintFor(HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1);
    assert.doesNotThrow(() => assertFrozenParametersUnchanged(HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1, fp));
    assert.throws(() => assertFrozenParametersUnchanged(HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1, 'tampered'));
    assert.throws(() =>
      assertRuntimeParametersMatch(HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1, {
        ...PR_CRYPTO_BREAKOUT_PARAMS,
        breakoutLookbackDays: 99,
      }),
    );
  });

  it('multi-asset trend buys on dual up-trend at rebalance', () => {
    const spy = risingBars('SECURITY:US:SPY:ARCX', 300);
    const decisions = evaluateMultiAssetTrend({
      barsByInstrument: { 'SECURITY:US:SPY:ARCX': spy },
      now: NOW,
      openPositions: {},
      rebalanceDue: true,
    });
    assert.ok(decisions.some((d) => d.action === 'BUY' && d.instrumentId === 'SECURITY:US:SPY:ARCX'));
    const closes = spy.map((b) => b.closeMinor);
    assert.ok(trendReturnBps(closes.slice(-63))! > 0n);
  });

  it('sector rotation holds top momentum names on monthly rebalance', () => {
    const barsByInstrument: Record<string, DailyBar[]> = {};
    for (const [idx, id] of [
      'SECURITY:US:XLF:ARCX',
      'SECURITY:US:XLK:ARCX',
      'SECURITY:US:XLE:ARCX',
    ].entries()) {
      barsByInstrument[id] = risingBars(id, 200 + idx * 30);
    }
    const decisions = evaluateSectorRotation({
      barsByInstrument,
      now: NOW,
      openPositions: {},
      rebalanceDue: true,
    });
    assert.equal(decisions.filter((d) => d.action === 'BUY').length, 3);
  });

  it('crypto breakout enters on synthetic 20-day high', () => {
    const id = 'CRYPTO:BTC:bitcoin:native:USD';
    const bars: DailyBar[] = [];
    for (let i = 0; i < 25; i++) {
      const close = i < 24 ? 10_000n : 12_000n;
      bars.push(
        Object.freeze({
          instrumentId: id,
          asOf: asUtcInstant(new Date(Date.parse('2024-01-01T00:00:00.000Z') + i * 86_400_000).toISOString()),
          closeMinor: close,
          highMinor: close,
          lowMinor: close - 10n,
          volumeUnits: 1_000_000n,
        }),
      );
    }
    bars[bars.length - 1] = Object.freeze({
      ...bars[bars.length - 1]!,
      closeMinor: 12_500n,
      highMinor: 12_500n,
      volumeUnits: 5_000_000n,
    });
    const decisions = evaluateCryptoMomentumBreakout({ barsByInstrument: { [id]: bars }, now: NOW, openPositions: {} });
    assert.ok(decisions.some((d) => d.action === 'BUY'));
  });

  it('cash sweep releases BIL before other strategies consume capital', () => {
    assert.equal(cashSweepReleasePriorityRank(), 0);
    const release = evaluateCashSweep({
      now: NOW,
      uncommittedCashMinor: 0n,
      bilPositionUnits: 2_000_000_000n,
      releaseForStrategyMinor: 50_000n,
      currency: 'USD',
    });
    assert.equal(release.length, 1);
    assert.equal(release[0]!.action, 'SELL');
    assert.match(release[0]!.rationale, /Release T-bill/);
  });

  it('overlay cannot enlarge a proposal', () => {
    const proposal = buildProductionRuleProposal({
      decision: {
        strategyId: HELIOS_PR_MULTI_ASSET_TREND_V1,
        action: 'BUY',
        instrumentId: 'SECURITY:US:SPY:ARCX',
        quantityUnits: '1000000000',
        rationale: 'test',
        ruleVersion: HELIOS_PR_RULE_VERSION,
        decidedAt: NOW,
      },
      notionalMinor: '10000',
      currency: 'USD',
      capsuleVersion: '1',
      evidenceRefs: [],
      now: NOW,
    });
    const adjusted = applyOverlayToProposal({
      proposal,
      flag: {
        flagId: 'f1',
        kind: 'VETO_CANDIDATE',
        evidenceRefs: ['filing:material_weakness'],
        rationale: 'veto',
        recordedAt: NOW,
        screeningModelId: 'helios.h14.screening-model.v1',
      },
    });
    assert.ok(BigInt(adjusted.adjustedNotionalMinor) <= 10_000n);
    assert.equal(adjusted.proposal.notionalMinor, adjusted.adjustedNotionalMinor);
  });

  it('overlay veto blocked zeros proposal notional for runtime consumers', () => {
    const proposal = buildProductionRuleProposal({
      decision: {
        strategyId: HELIOS_PR_MULTI_ASSET_TREND_V1,
        action: 'BUY',
        instrumentId: 'SECURITY:US:SPY:ARCX',
        quantityUnits: '1000000000',
        rationale: 'test',
        ruleVersion: HELIOS_PR_RULE_VERSION,
        decidedAt: NOW,
      },
      notionalMinor: '1',
      currency: 'USD',
      capsuleVersion: '1',
      evidenceRefs: [],
      now: NOW,
    });
    const adjusted = applyOverlayToProposal({
      proposal,
      flag: {
        flagId: 'f2',
        kind: 'VETO_CANDIDATE',
        evidenceRefs: ['filing:material_weakness'],
        rationale: 'veto',
        recordedAt: NOW,
        screeningModelId: 'helios.h14.screening-model.v1',
      },
    });
    assert.equal(adjusted.blocked, true);
    assert.equal(adjusted.proposal.notionalMinor, '0');
  });

  it('meta-allocator caps narrow deployment', () => {
    const capped = cappedDeploymentMinor({
      strategyId: HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
      availableCashMinor: 100_000n,
      requestedMinor: 100_000n,
    });
    assert.ok(capped < 100_000n);
  });

  it('historical backtest book is labelled HISTORICAL and not forward evidence', () => {
    const book = backtestProductionRuleOnH12({
      strategyId: HELIOS_PR_MULTI_ASSET_TREND_V1,
      barCount: 120,
      now: NOW,
    });
    assert.equal(book.evidenceClass, 'HISTORICAL');
    assert.equal(book.lane, 'HISTORICAL_BACKTEST');
    assert.equal(book.grantsForwardEvidence, false);
    assert.ok(book.decisionCount >= 0);
  });

  it('produceProductionRuleProposals never grants order submission', () => {
    const spy = risingBars('SECURITY:US:SPY:ARCX', 280);
    const proposals = produceProductionRuleProposals({
      now: NOW,
      barsByInstrument: { 'SECURITY:US:SPY:ARCX': spy },
      openPositions: {},
      cryptoPositions: {},
      uncommittedCashMinor: 10_000n,
      bilPositionUnits: 0n,
      capitalNeedMinor: 0n,
      rebalanceDue: true,
      currency: 'USD',
      evidenceRefs: ['h12:fixture'],
    });
    for (const p of proposals) {
      assert.equal(p.grantsOrderSubmission, false);
    }
  });
});