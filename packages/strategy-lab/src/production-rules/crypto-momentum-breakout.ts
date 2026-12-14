import type { UtcInstant } from '@solstice/domain';

import {
  averageVolumeUnits,
  rollingHighMinor,
  rollingLowMinor,
} from './numeric.ts';
import { PR_CRYPTO_BREAKOUT_PARAMS } from './parameters.ts';
import { HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1, HELIOS_PR_RULE_VERSION } from './taxonomy.ts';
import type { DailyBar, OpenPositionSnapshot, ProductionRuleDecision } from './types.ts';
import { CRYPTO_MOMENTUM_UNIVERSE } from './universe.ts';

export type CryptoMomentumBreakoutInput = {
  readonly barsByInstrument: Readonly<Record<string, readonly DailyBar[]>>;
  readonly now: UtcInstant;
  readonly openPositions: Readonly<Record<string, OpenPositionSnapshot>>;
};

export function evaluateCryptoMomentumBreakout(
  input: CryptoMomentumBreakoutInput,
): readonly ProductionRuleDecision[] {
  const decisions: ProductionRuleDecision[] = [];
  const params = PR_CRYPTO_BREAKOUT_PARAMS;

  for (const instrumentId of CRYPTO_MOMENTUM_UNIVERSE) {
    const bars = input.barsByInstrument[instrumentId] ?? [];
    if (bars.length === 0) {
      continue;
    }
    const last = bars[bars.length - 1]!;
    const position = input.openPositions[instrumentId];

    if (!position) {
      const rangeHigh = rollingHighMinor(bars.slice(0, -1), params.breakoutLookbackDays);
      const avgVol = averageVolumeUnits(bars.slice(0, -1), params.breakoutLookbackDays);
      if (rangeHigh === null || avgVol === null || avgVol <= 0n) {
        continue;
      }
      const volumeOk =
        last.volumeUnits * 10_000n >= avgVol * BigInt(params.volumeConfirmRatioScaled);
      if (last.closeMinor > rangeHigh && volumeOk) {
        decisions.push(
          Object.freeze({
            strategyId: HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
            action: 'BUY',
            instrumentId,
            quantityUnits: params.quantityUnits,
            rationale: '20-day high breakout with volume confirmation',
            ruleVersion: HELIOS_PR_RULE_VERSION,
            decidedAt: input.now,
          }),
        );
      }
      continue;
    }

    const low10 = rollingLowMinor(bars, params.exitLookbackDays);
    const hwm = position.highWaterMarkMinor ?? last.closeMinor;
    const volStop =
      hwm - (hwm * BigInt(params.volStopMultiplierScaled)) / 1_000_000n / 100n;

    if (low10 !== null && last.closeMinor < low10) {
      decisions.push(
        Object.freeze({
          strategyId: HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
          action: 'SELL',
          instrumentId,
          quantityUnits: position.quantityUnits.toString(),
          rationale: '10-day low exit',
          ruleVersion: HELIOS_PR_RULE_VERSION,
          decidedAt: input.now,
          metadata: Object.freeze({ exitReason: 'LOW_BREAK' }),
        }),
      );
    } else if (last.closeMinor < volStop) {
      decisions.push(
        Object.freeze({
          strategyId: HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
          action: 'SELL',
          instrumentId,
          quantityUnits: position.quantityUnits.toString(),
          rationale: 'Volatility stop from high water mark',
          ruleVersion: HELIOS_PR_RULE_VERSION,
          decidedAt: input.now,
          metadata: Object.freeze({ exitReason: 'VOL_STOP' }),
        }),
      );
    }
  }

  return Object.freeze(decisions);
}