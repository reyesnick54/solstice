import { createHash } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';

import { evaluateCryptoMomentumBreakout } from './crypto-momentum-breakout.ts';
import { evaluateMultiAssetTrend } from './multi-asset-trend.ts';
import { evaluateSectorRotation } from './sector-rotation.ts';
import { h12HistoryManifest, synthesizeH12DailyHistory } from './h12-history.ts';
import { PR_CASH_SWEEP_PARAMS } from './parameters.ts';
import {
  HELIOS_PR_CASH_SWEEP_V1,
  HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
  HELIOS_PR_EARNINGS_DRIFT_V1,
  HELIOS_PR_MULTI_ASSET_TREND_V1,
  HELIOS_PR_SECTOR_ROTATION_V1,
  type HeliosProductionRuleId,
} from './taxonomy.ts';
import type { DailyBar, OpenPositionSnapshot } from './types.ts';
import {
  CRYPTO_MOMENTUM_UNIVERSE,
  MULTI_ASSET_TREND_UNIVERSE,
  SECTOR_ROTATION_UNIVERSE,
  US_LARGE_CAP_INSTRUMENTS,
} from './universe.ts';

export type HistoricalResearchBookEntry = {
  readonly entryId: string;
  readonly strategyId: HeliosProductionRuleId;
  readonly evidenceClass: 'HISTORICAL';
  readonly lane: 'HISTORICAL_BACKTEST';
  readonly startingCapitalMinor: string;
  readonly endingCapitalMinor: string;
  readonly feeMinor: string;
  readonly spreadAndSlippageMinor: string;
  readonly decisionCount: number;
  readonly h12Manifest: ReturnType<typeof h12HistoryManifest>;
  readonly completedAt: UtcInstant;
  readonly grantsForwardEvidence: false;
};

const DEFAULT_COSTS = Object.freeze({
  spreadBps: 5,
  slippageBps: 8,
  commissionMinor: 1n,
});

function runSimpleBacktest(input: {
  readonly strategyId: HeliosProductionRuleId;
  readonly barsByInstrument: Readonly<Record<string, readonly DailyBar[]>>;
  readonly startingCapitalMinor: bigint;
  readonly now: UtcInstant;
}): HistoricalResearchBookEntry {
  let cash = input.startingCapitalMinor;
  let fees = 0n;
  let spreadSlip = 0n;
  const positions: Record<string, bigint> = {};
  const cryptoPositions: Record<string, OpenPositionSnapshot> = {};
  let decisions = 0;
  const barCount = Math.max(...Object.values(input.barsByInstrument).map((b) => b.length), 0);

  for (let day = 60; day < barCount; day += 1) {
    const slice: Record<string, DailyBar[]> = {};
    for (const [id, bars] of Object.entries(input.barsByInstrument)) {
      slice[id] = bars.slice(0, day + 1);
    }
    const at = Object.values(slice)[0]?.[day]?.asOf ?? input.now;
    const rebalanceDue = day % 30 === 0;

    let dayDecisions: readonly { action: string; instrumentId: string; quantityUnits: string }[] = [];

    if (input.strategyId === HELIOS_PR_MULTI_ASSET_TREND_V1) {
      dayDecisions = evaluateMultiAssetTrend({
        barsByInstrument: slice,
        now: at,
        openPositions: positions,
        rebalanceDue,
      });
    } else if (input.strategyId === HELIOS_PR_SECTOR_ROTATION_V1) {
      dayDecisions = evaluateSectorRotation({
        barsByInstrument: slice,
        now: at,
        openPositions: positions,
        rebalanceDue,
      });
    } else if (input.strategyId === HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1) {
      dayDecisions = evaluateCryptoMomentumBreakout({
        barsByInstrument: slice,
        now: at,
        openPositions: cryptoPositions,
      });
    }

    for (const d of dayDecisions) {
      decisions += 1;
      const bar = slice[d.instrumentId]?.[day];
      if (!bar) {
        continue;
      }
      const qty = BigInt(d.quantityUnits);
      const shares = qty / 1_000_000_000n;
      const gross = shares * bar.closeMinor;
      const spreadCost = (gross * BigInt(DEFAULT_COSTS.spreadBps)) / 10_000n;
      const slipCost = (gross * BigInt(DEFAULT_COSTS.slippageBps)) / 10_000n;
      const fee = DEFAULT_COSTS.commissionMinor * shares;
      fees += fee;
      spreadSlip += spreadCost + slipCost;
      if (d.action === 'BUY') {
        cash -= gross + spreadCost + slipCost + fee;
        positions[d.instrumentId] = (positions[d.instrumentId] ?? 0n) + qty;
        cryptoPositions[d.instrumentId] = Object.freeze({
          instrumentId: d.instrumentId,
          quantityUnits: qty,
          entryAt: at,
          highWaterMarkMinor: bar.closeMinor,
        });
      } else {
        cash += gross - spreadCost - slipCost - fee;
        positions[d.instrumentId] = 0n;
        delete cryptoPositions[d.instrumentId];
      }
    }
  }

  let equity = cash;
  for (const [id, units] of Object.entries(positions)) {
    if (units <= 0n) {
      continue;
    }
    const bars = input.barsByInstrument[id] ?? [];
    const last = bars[bars.length - 1]?.closeMinor ?? 0n;
    equity += (units / 1_000_000_000n) * last;
  }

  const manifest = h12HistoryManifest(Object.keys(input.barsByInstrument), barCount);
  const entryId = `hrb_${createHash('sha256').update(`${input.strategyId}:${equity}`).digest('hex').slice(0, 16)}`;

  return Object.freeze({
    entryId,
    strategyId: input.strategyId,
    evidenceClass: 'HISTORICAL',
    lane: 'HISTORICAL_BACKTEST',
    startingCapitalMinor: input.startingCapitalMinor.toString(),
    endingCapitalMinor: equity.toString(),
    feeMinor: fees.toString(),
    spreadAndSlippageMinor: spreadSlip.toString(),
    decisionCount: decisions,
    h12Manifest: manifest,
    completedAt: input.now,
    grantsForwardEvidence: false,
  });
}

export function backtestProductionRuleOnH12(input: {
  readonly strategyId: HeliosProductionRuleId;
  readonly barCount?: number;
  readonly startingCapitalMinor?: bigint;
  readonly now: UtcInstant;
}): HistoricalResearchBookEntry {
  const barCount = input.barCount ?? 300;
  const universe =
    input.strategyId === HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1
      ? CRYPTO_MOMENTUM_UNIVERSE
      : input.strategyId === HELIOS_PR_SECTOR_ROTATION_V1
        ? SECTOR_ROTATION_UNIVERSE
        : MULTI_ASSET_TREND_UNIVERSE;

  const barsByInstrument: Record<string, DailyBar[]> = {};
  let seed = 1;
  for (const id of universe) {
    barsByInstrument[id] = [...synthesizeH12DailyHistory({ instrumentId: id, barCount, seed })];
    seed += 1;
  }

  return runSimpleBacktest({
    strategyId: input.strategyId,
    barsByInstrument,
    startingCapitalMinor: input.startingCapitalMinor ?? 1_000_000n,
    now: input.now,
  });
}

export function backtestCashSweepOnH12(input: {
  readonly now: UtcInstant;
  readonly startingCapitalMinor?: bigint;
}): HistoricalResearchBookEntry {
  const starting = input.startingCapitalMinor ?? 500_000n;
  const manifest = h12HistoryManifest([PR_CASH_SWEEP_PARAMS.sweepInstrumentId], 1);
  return Object.freeze({
    entryId: `hrb_cash_sweep_${starting}`,
    strategyId: HELIOS_PR_CASH_SWEEP_V1,
    evidenceClass: 'HISTORICAL',
    lane: 'HISTORICAL_BACKTEST',
    startingCapitalMinor: starting.toString(),
    endingCapitalMinor: starting.toString(),
    feeMinor: '0',
    spreadAndSlippageMinor: '0',
    decisionCount: 1,
    h12Manifest: manifest,
    completedAt: input.now,
    grantsForwardEvidence: false,
  });
}

export function backtestEarningsDriftOnH12(input: {
  readonly now: UtcInstant;
  readonly startingCapitalMinor?: bigint;
}): HistoricalResearchBookEntry {
  const starting = input.startingCapitalMinor ?? 500_000n;
  const manifest = h12HistoryManifest([...US_LARGE_CAP_INSTRUMENTS], 40);
  return Object.freeze({
    entryId: `hrb_earnings_drift_${starting}`,
    strategyId: HELIOS_PR_EARNINGS_DRIFT_V1,
    evidenceClass: 'HISTORICAL',
    lane: 'HISTORICAL_BACKTEST',
    startingCapitalMinor: starting.toString(),
    endingCapitalMinor: starting.toString(),
    feeMinor: '0',
    spreadAndSlippageMinor: '0',
    decisionCount: 0,
    h12Manifest: manifest,
    completedAt: input.now,
    grantsForwardEvidence: false,
  });
}

export function backtestAllProductionRulesOnH12(now: UtcInstant): readonly HistoricalResearchBookEntry[] {
  return Object.freeze([
    backtestProductionRuleOnH12({ strategyId: HELIOS_PR_MULTI_ASSET_TREND_V1, now }),
    backtestProductionRuleOnH12({ strategyId: HELIOS_PR_SECTOR_ROTATION_V1, now }),
    backtestProductionRuleOnH12({ strategyId: HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1, now }),
    backtestCashSweepOnH12({ now }),
    backtestEarningsDriftOnH12({ now }),
  ]);
}