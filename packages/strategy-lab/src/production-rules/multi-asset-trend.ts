import type { UtcInstant } from '@solstice/domain';

import { PR_MULTI_ASSET_TREND_PARAMS } from './parameters.ts';
import {
  momentumBpsExcludingRecent,
  realizedVolBps,
  tradingDaysForMonths,
  trendReturnBps,
  volScaledWeightBps,
} from './numeric.ts';
import { HELIOS_PR_MULTI_ASSET_TREND_V1, HELIOS_PR_RULE_VERSION } from './taxonomy.ts';
import type { DailyBar, ProductionRuleDecision } from './types.ts';
import { MULTI_ASSET_TREND_UNIVERSE } from './universe.ts';

export type MultiAssetTrendInput = {
  readonly barsByInstrument: Readonly<Record<string, readonly DailyBar[]>>;
  readonly now: UtcInstant;
  readonly openPositions: Readonly<Record<string, bigint>>;
  readonly rebalanceDue: boolean;
};

export function evaluateMultiAssetTrend(input: MultiAssetTrendInput): readonly ProductionRuleDecision[] {
  const longDays = tradingDaysForMonths(PR_MULTI_ASSET_TREND_PARAMS.trendLongMonths);
  const shortDays = tradingDaysForMonths(PR_MULTI_ASSET_TREND_PARAMS.trendShortMonths);
  const decisions: ProductionRuleDecision[] = [];

  const targets = new Map<string, number>();

  for (const instrumentId of MULTI_ASSET_TREND_UNIVERSE) {
    const bars = input.barsByInstrument[instrumentId] ?? [];
    const closes = bars.map((b) => b.closeMinor);
    if (closes.length < longDays) {
      continue;
    }
    const longTrend = trendReturnBps(closes.slice(-longDays));
    const shortTrend = trendReturnBps(closes.slice(-shortDays));
    if (longTrend === null || shortTrend === null || longTrend <= 0n || shortTrend <= 0n) {
      continue;
    }
    const vol = realizedVolBps(closes.slice(-PR_MULTI_ASSET_TREND_PARAMS.volLookbackDays)) ?? 1n;
    const weight = volScaledWeightBps({
      realizedVolBps: vol,
      targetVolBps: PR_MULTI_ASSET_TREND_PARAMS.targetVolBps,
      maxWeightBps: PR_MULTI_ASSET_TREND_PARAMS.maxWeightPerAssetBps,
    });
    if (weight > 0) {
      targets.set(instrumentId, weight);
    }
  }

  if (input.rebalanceDue) {
    for (const [instrumentId, weightBps] of targets) {
      const owned = input.openPositions[instrumentId] ?? 0n;
      if (owned <= 0n) {
        decisions.push(
          Object.freeze({
            strategyId: HELIOS_PR_MULTI_ASSET_TREND_V1,
            action: 'BUY',
            instrumentId,
            quantityUnits: '1000000000',
            rationale: `12m and 3m trend up; vol-scaled target weight ${weightBps} bps`,
            ruleVersion: HELIOS_PR_RULE_VERSION,
            decidedAt: input.now,
            targetWeightBps: weightBps,
          }),
        );
      }
    }
    for (const instrumentId of Object.keys(input.openPositions)) {
      if (!targets.has(instrumentId) && (input.openPositions[instrumentId] ?? 0n) > 0n) {
        decisions.push(
          Object.freeze({
            strategyId: HELIOS_PR_MULTI_ASSET_TREND_V1,
            action: 'SELL',
            instrumentId,
            quantityUnits: input.openPositions[instrumentId]!.toString(),
            rationale: 'Trend filter no longer satisfied on rebalance',
            ruleVersion: HELIOS_PR_RULE_VERSION,
            decidedAt: input.now,
          }),
        );
      }
    }
  }

  return Object.freeze(decisions);
}

/** Exported for tests — 6-month momentum helper reused by sector rotation with different skip window. */
export { momentumBpsExcludingRecent };