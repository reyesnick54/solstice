import type { UtcInstant } from '@solstice/domain';

import {
  HELIOS_PR_AI_RESEARCH_OVERLAY_V1,
  HELIOS_PR_CASH_SWEEP_V1,
  HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
  HELIOS_PR_EARNINGS_DRIFT_V1,
  HELIOS_PR_MULTI_ASSET_TREND_V1,
  HELIOS_PR_RULE_VERSION,
  HELIOS_PR_SECTOR_ROTATION_V1,
  type HeliosProductionRuleId,
} from './taxonomy.ts';

export type FrozenParameterRecord = {
  readonly strategyId: HeliosProductionRuleId;
  readonly version: typeof HELIOS_PR_RULE_VERSION;
  readonly fingerprint: string;
  readonly effectiveFrom: UtcInstant;
  readonly parameters: Readonly<Record<string, string | number | boolean>>;
};

function fp(strategyId: string, params: Readonly<Record<string, string | number | boolean>>): string {
  return JSON.stringify({ strategyId, version: HELIOS_PR_RULE_VERSION, params });
}

export const PR_MULTI_ASSET_TREND_PARAMS = Object.freeze({
  trendLongMonths: 12,
  trendShortMonths: 3,
  rebalanceCadenceDays: 30,
  volLookbackDays: 20,
  targetVolBps: 1_000,
  maxWeightPerAssetBps: 2_500,
});

export const PR_SECTOR_ROTATION_PARAMS = Object.freeze({
  momentumMonths: 6,
  skipRecentMonthDays: 21,
  topCount: 3,
  rebalanceCadenceDays: 30,
  equalWeightBps: 3_333,
});

export const PR_CRYPTO_BREAKOUT_PARAMS = Object.freeze({
  breakoutLookbackDays: 20,
  exitLookbackDays: 10,
  volumeConfirmRatioScaled: 12_000,
  volStopMultiplierScaled: 25_000,
  quantityUnits: '1000000000',
});

export const PR_CASH_SWEEP_PARAMS = Object.freeze({
  sweepInstrumentId: 'SECURITY:US:BIL:ARCX',
  releasePriorityRank: 0,
  maxSweepWeightBps: 10_000,
});

export const PR_EARNINGS_DRIFT_PARAMS = Object.freeze({
  surpriseThresholdScaled: 15_000,
  maxHoldTradingDays: 40,
  universeTag: 'US_LARGE_CAP',
  epsDimension: 'EPS',
});

export const PR_AI_OVERLAY_PARAMS = Object.freeze({
  vetoShrinkFactorBps: 5_000,
  screeningModelId: 'helios.h14.screening-model.v1',
  supportBoostForbidden: true,
});

const FROZEN_BY_STRATEGY: Readonly<Record<HeliosProductionRuleId, Readonly<Record<string, string | number | boolean>>>> =
  Object.freeze({
    [HELIOS_PR_MULTI_ASSET_TREND_V1]: PR_MULTI_ASSET_TREND_PARAMS,
    [HELIOS_PR_SECTOR_ROTATION_V1]: PR_SECTOR_ROTATION_PARAMS,
    [HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1]: PR_CRYPTO_BREAKOUT_PARAMS,
    [HELIOS_PR_CASH_SWEEP_V1]: PR_CASH_SWEEP_PARAMS,
    [HELIOS_PR_EARNINGS_DRIFT_V1]: PR_EARNINGS_DRIFT_PARAMS,
    [HELIOS_PR_AI_RESEARCH_OVERLAY_V1]: PR_AI_OVERLAY_PARAMS,
  });

export function frozenParametersFor(strategyId: HeliosProductionRuleId): Readonly<Record<string, string | number | boolean>> {
  return FROZEN_BY_STRATEGY[strategyId];
}

export function parameterFingerprintFor(strategyId: HeliosProductionRuleId): string {
  return fp(strategyId, frozenParametersFor(strategyId));
}

export function sealFrozenParameterRecord(input: {
  readonly strategyId: HeliosProductionRuleId;
  readonly effectiveFrom: UtcInstant;
}): FrozenParameterRecord {
  const parameters = frozenParametersFor(input.strategyId);
  return Object.freeze({
    strategyId: input.strategyId,
    version: HELIOS_PR_RULE_VERSION,
    fingerprint: fp(input.strategyId, parameters),
    effectiveFrom: input.effectiveFrom,
    parameters,
  });
}

/**
 * Forward-alpha evidence: runtime parameters must match the sealed fingerprint for the strategy version.
 */
export function assertFrozenParametersUnchanged(
  strategyId: HeliosProductionRuleId,
  runtimeFingerprint: string,
): void {
  const expected = parameterFingerprintFor(strategyId);
  if (runtimeFingerprint !== expected) {
    throw new Error(
      `frozen parameter violation for ${strategyId}: expected ${expected}, got ${runtimeFingerprint}`,
    );
  }
}

export function assertRuntimeParametersMatch(
  strategyId: HeliosProductionRuleId,
  runtime: Readonly<Record<string, string | number | boolean>>,
): void {
  const expected = frozenParametersFor(strategyId);
  const keys = Object.keys(expected).sort();
  for (const key of keys) {
    if (runtime[key] !== expected[key]) {
      throw new Error(`frozen parameter field ${key} mismatch for ${strategyId}`);
    }
  }
}