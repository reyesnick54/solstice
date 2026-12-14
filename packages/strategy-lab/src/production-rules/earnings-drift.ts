import type { UtcInstant } from '@solstice/domain';

import { PR_EARNINGS_DRIFT_PARAMS } from './parameters.ts';
import { HELIOS_PR_EARNINGS_DRIFT_V1, HELIOS_PR_RULE_VERSION } from './taxonomy.ts';
import type { ProductionRuleDecision } from './types.ts';
import { US_LARGE_CAP_INSTRUMENTS } from './universe.ts';

/** Minimal surprise tensor slice — full EARN03 tensor from earnings-intelligence. */
export type EarningsSurpriseTensorSlice = {
  readonly cells: readonly {
    readonly dimension: string;
    readonly standardizedSurprise: number | null;
    readonly quality: { readonly state: string };
  }[];
};

export type EarningsDriftInput = {
  readonly now: UtcInstant;
  readonly instrumentId: string;
  readonly tensor: EarningsSurpriseTensorSlice;
  readonly tradingDaysSinceEvent: number;
  readonly openPositionUnits: bigint;
  readonly earningsEventRef: string;
};

function largestEpsSurpriseScaled(tensor: EarningsSurpriseTensorSlice): number | null {
  let best: number | null = null;
  for (const cell of tensor.cells) {
    if (cell.dimension !== 'EPS') {
      continue;
    }
    if (cell.quality.state !== 'VALID') {
      continue;
    }
    if (cell.standardizedSurprise === null) {
      continue;
    }
    const abs = Math.abs(cell.standardizedSurprise);
    if (best === null || abs > best) {
      best = abs;
    }
  }
  return best;
}

export function evaluateEarningsDrift(input: EarningsDriftInput): ProductionRuleDecision {
  const params = PR_EARNINGS_DRIFT_PARAMS;

  if (!(US_LARGE_CAP_INSTRUMENTS as readonly string[]).includes(input.instrumentId)) {
    return Object.freeze({
      strategyId: HELIOS_PR_EARNINGS_DRIFT_V1,
      action: 'NO_ACTION',
      instrumentId: input.instrumentId,
      quantityUnits: '0',
      rationale: 'Instrument outside US_LARGE_CAP earnings drift universe',
      ruleVersion: HELIOS_PR_RULE_VERSION,
      decidedAt: input.now,
    });
  }

  const surprise = largestEpsSurpriseScaled(input.tensor);
  const large =
    surprise !== null && surprise >= params.surpriseThresholdScaled;

  if (input.openPositionUnits > 0n) {
    if (input.tradingDaysSinceEvent >= params.maxHoldTradingDays) {
      return Object.freeze({
        strategyId: HELIOS_PR_EARNINGS_DRIFT_V1,
        action: 'SELL',
        instrumentId: input.instrumentId,
        quantityUnits: input.openPositionUnits.toString(),
        rationale: 'Earnings drift horizon elapsed',
        ruleVersion: HELIOS_PR_RULE_VERSION,
        decidedAt: input.now,
      });
    }
    return Object.freeze({
      strategyId: HELIOS_PR_EARNINGS_DRIFT_V1,
      action: 'NO_ACTION',
      instrumentId: input.instrumentId,
      quantityUnits: '0',
      rationale: 'Hold earnings drift position within horizon',
      ruleVersion: HELIOS_PR_RULE_VERSION,
      decidedAt: input.now,
    });
  }

  if (!large) {
    return Object.freeze({
      strategyId: HELIOS_PR_EARNINGS_DRIFT_V1,
      action: 'NO_ACTION',
      instrumentId: input.instrumentId,
      quantityUnits: '0',
      rationale: 'Earnings surprise below large-surprise threshold',
      ruleVersion: HELIOS_PR_RULE_VERSION,
      decidedAt: input.now,
    });
  }

  const direction =
    surprise !== null && input.tensor.cells.some((c) => c.dimension === 'EPS' && (c.standardizedSurprise ?? 0) > 0)
      ? 'BUY'
      : 'SELL';

  return Object.freeze({
    strategyId: HELIOS_PR_EARNINGS_DRIFT_V1,
    action: direction,
    instrumentId: input.instrumentId,
    quantityUnits: '1000000000',
    rationale: `Large EPS surprise after EDGAR event ${input.earningsEventRef}`,
    ruleVersion: HELIOS_PR_RULE_VERSION,
    decidedAt: input.now,
    metadata: Object.freeze({
      surpriseScaled: surprise,
      tradingDaysSinceEvent: input.tradingDaysSinceEvent,
    }),
  });
}