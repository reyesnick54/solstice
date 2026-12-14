import type { UtcInstant } from '@solstice/domain';

import { momentumBpsExcludingRecent, tradingDaysForMonths } from './numeric.ts';
import { PR_SECTOR_ROTATION_PARAMS } from './parameters.ts';
import { HELIOS_PR_RULE_VERSION, HELIOS_PR_SECTOR_ROTATION_V1 } from './taxonomy.ts';
import type { DailyBar, ProductionRuleDecision } from './types.ts';
import { SECTOR_ROTATION_UNIVERSE } from './universe.ts';

export type SectorRotationInput = {
  readonly barsByInstrument: Readonly<Record<string, readonly DailyBar[]>>;
  readonly now: UtcInstant;
  readonly openPositions: Readonly<Record<string, bigint>>;
  readonly rebalanceDue: boolean;
};

export function evaluateSectorRotation(input: SectorRotationInput): readonly ProductionRuleDecision[] {
  if (!input.rebalanceDue) {
    return Object.freeze([]);
  }

  const momentumDays = tradingDaysForMonths(PR_SECTOR_ROTATION_PARAMS.momentumMonths);
  const ranked: { instrumentId: string; momentumBps: bigint }[] = [];

  for (const instrumentId of SECTOR_ROTATION_UNIVERSE) {
    const bars = input.barsByInstrument[instrumentId] ?? [];
    const closes = bars.map((b) => b.closeMinor);
    const mom = momentumBpsExcludingRecent(
      closes,
      momentumDays,
      PR_SECTOR_ROTATION_PARAMS.skipRecentMonthDays,
    );
    if (mom !== null) {
      ranked.push({ instrumentId, momentumBps: mom });
    }
  }

  ranked.sort((a, b) => (a.momentumBps === b.momentumBps ? 0 : a.momentumBps > b.momentumBps ? -1 : 1));
  const top = new Set(ranked.slice(0, PR_SECTOR_ROTATION_PARAMS.topCount).map((r) => r.instrumentId));

  const decisions: ProductionRuleDecision[] = [];

  for (const instrumentId of top) {
    if ((input.openPositions[instrumentId] ?? 0n) <= 0n) {
      decisions.push(
        Object.freeze({
          strategyId: HELIOS_PR_SECTOR_ROTATION_V1,
          action: 'BUY',
          instrumentId,
          quantityUnits: '1000000000',
          rationale: `Top ${PR_SECTOR_ROTATION_PARAMS.topCount} sector momentum (6m excl. last month)`,
          ruleVersion: HELIOS_PR_RULE_VERSION,
          decidedAt: input.now,
          targetWeightBps: PR_SECTOR_ROTATION_PARAMS.equalWeightBps,
        }),
      );
    }
  }

  for (const instrumentId of Object.keys(input.openPositions)) {
    if (!top.has(instrumentId) && (input.openPositions[instrumentId] ?? 0n) > 0n) {
      decisions.push(
        Object.freeze({
          strategyId: HELIOS_PR_SECTOR_ROTATION_V1,
          action: 'SELL',
          instrumentId,
          quantityUnits: input.openPositions[instrumentId]!.toString(),
          rationale: 'Dropped from top-three sector momentum on monthly rebalance',
          ruleVersion: HELIOS_PR_RULE_VERSION,
          decidedAt: input.now,
        }),
      );
    }
  }

  return Object.freeze(decisions);
}