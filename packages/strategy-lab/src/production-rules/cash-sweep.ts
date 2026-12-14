import type { UtcInstant } from '@solstice/domain';

import { PR_CASH_SWEEP_PARAMS } from './parameters.ts';
import { HELIOS_PR_CASH_SWEEP_V1, HELIOS_PR_RULE_VERSION } from './taxonomy.ts';
import type { ProductionRuleDecision } from './types.ts';
import { CASH_SWEEP_INSTRUMENT_BIL } from './universe.ts';

export type CashSweepInput = {
  readonly now: UtcInstant;
  readonly uncommittedCashMinor: bigint;
  readonly bilPositionUnits: bigint;
  readonly releaseForStrategyMinor: bigint;
  readonly currency: string;
};

/**
 * Parks uncommitted cash in BIL; releases BIL first when another strategy needs capital.
 */
export function evaluateCashSweep(input: CashSweepInput): readonly ProductionRuleDecision[] {
  const bil = PR_CASH_SWEEP_PARAMS.sweepInstrumentId;
  const decisions: ProductionRuleDecision[] = [];

  if (input.releaseForStrategyMinor > 0n && input.bilPositionUnits > 0n) {
    decisions.push(
      Object.freeze({
        strategyId: HELIOS_PR_CASH_SWEEP_V1,
        action: 'SELL',
        instrumentId: bil,
        quantityUnits: input.bilPositionUnits.toString(),
        rationale: 'Release T-bill ETF first for downstream strategy capital need',
        ruleVersion: HELIOS_PR_RULE_VERSION,
        decidedAt: input.now,
        metadata: Object.freeze({
          releaseForStrategyMinor: input.releaseForStrategyMinor.toString(),
          priorityRank: PR_CASH_SWEEP_PARAMS.releasePriorityRank,
        }),
      }),
    );
    return Object.freeze(decisions);
  }

  if (input.uncommittedCashMinor > 0n && input.bilPositionUnits <= 0n) {
    decisions.push(
      Object.freeze({
        strategyId: HELIOS_PR_CASH_SWEEP_V1,
        action: 'BUY',
        instrumentId: bil,
        quantityUnits: '1000000000',
        rationale: 'Sweep uncommitted cash into BIL',
        ruleVersion: HELIOS_PR_RULE_VERSION,
        decidedAt: input.now,
        metadata: Object.freeze({
          uncommittedCashMinor: input.uncommittedCashMinor.toString(),
          currency: input.currency,
        }),
      }),
    );
  }

  return Object.freeze(decisions);
}

export function cashSweepReleasePriorityRank(): number {
  return PR_CASH_SWEEP_PARAMS.releasePriorityRank;
}