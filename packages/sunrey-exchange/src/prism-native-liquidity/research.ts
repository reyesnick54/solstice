/**
 * Helios and Strategy Lab integration surface (research-only).
 * No autonomous deployment of treasury or customer assets.
 */
import type { UtcInstant } from '../../../domain/src/time.ts';
import { candidateReservationPrice, type ReservationPriceInput } from './quotation-model.ts';
import type { LiquidityQualityReport, NativeLiquidityState } from './types.ts';

export type HeliosReplayObservation = {
  readonly observationId: string;
  readonly marketId: string;
  readonly at: UtcInstant;
  readonly legitimateOrderFlow: boolean;
  readonly midPriceUnits: bigint;
  readonly spreadBps: bigint;
};

export type StrategyComparisonReport = {
  readonly strategyId: string;
  readonly shadowQuoteCount: number;
  readonly paperFillCount: number;
  readonly inventoryRiskScore: bigint;
  readonly performanceAttribution: Readonly<Record<string, bigint>>;
  readonly stressScenarioSurvived: boolean;
};

export function replayHistoricalObservations(
  observations: readonly HeliosReplayObservation[],
): { readonly count: number; readonly legitimateOnly: true } {
  for (const row of observations) {
    if (!row.legitimateOrderFlow) {
      throw new TypeError('HELIOS_REPLAY_REQUIRES_LEGITIMATE_DATA');
    }
  }
  return Object.freeze({ count: observations.length, legitimateOnly: true });
}

export function shadowQuote(input: ReservationPriceInput): { readonly reservationPrice: bigint; readonly deployed: false } {
  return Object.freeze({
    reservationPrice: candidateReservationPrice(input),
    deployed: false,
  });
}

export function compareStrategies(input: {
  readonly strategies: readonly { readonly strategyId: string; readonly shadowQuotes: number; readonly paperFills: number }[];
  readonly state: NativeLiquidityState;
  readonly quality: LiquidityQualityReport;
}): readonly StrategyComparisonReport[] {
  return input.strategies.map((s) =>
    Object.freeze({
      strategyId: s.strategyId,
      shadowQuoteCount: s.shadowQuotes,
      paperFillCount: s.paperFills,
      inventoryRiskScore: input.state.marketMakerInventory,
      performanceAttribution: Object.freeze({
        spreadCaptureBps: input.quality.averageSpreadUnits ?? 0n,
        resilienceBps: input.quality.resilienceScoreBps,
      }),
      stressScenarioSurvived: input.quality.resilienceScoreBps >= 4_000n,
    }),
  );
}

export const HELIOS_MAY_NOT_DEPLOY_TREASURY = true as const;