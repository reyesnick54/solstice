/**
 * Expose MD06 universe instruments through the M04 deterministic tradability classifier.
 */

import { assessMarketDataQuality } from '../../../multi-asset/data-quality.ts';
import { evaluateTradability } from '../../../multi-asset/tradability.ts';
import type { MultiAssetInstrumentRecord } from '../../../multi-asset/m01/types.ts';
import type { MultiAssetObservationBundle } from '../../../multi-asset/m02/types.ts';
import type { MultiAssetSessionContractRecord } from '../../../multi-asset/m03/types.ts';
import type { MarketStateEvaluationInput, MarketTradabilityDecision } from '../../../multi-asset/types.ts';
import type { HeliosMultiAssetUniverseVersionRecord, HeliosUniverseInstrumentConfig } from './types.ts';

export type HeliosUniverseTradabilityInput = {
  readonly universe: HeliosMultiAssetUniverseVersionRecord;
  readonly instrumentId: string;
  readonly observations: MultiAssetObservationBundle;
  readonly sessionContract: MultiAssetSessionContractRecord;
  readonly now: import('@solstice/domain').UtcInstant;
  /** Average daily dollar volume in USD minor (cents); when below the configured floor the instrument is RESEARCH_ONLY. */
  readonly averageDailyDollarVolumeMinor: bigint | null;
};

export function findUniverseInstrumentConfig(
  universe: HeliosMultiAssetUniverseVersionRecord,
  instrumentId: string,
): HeliosUniverseInstrumentConfig | undefined {
  return universe.instruments.find((row) => row.instrumentId === instrumentId);
}

export function isBelowUniverseLiquidityFloor(
  config: HeliosUniverseInstrumentConfig,
  averageDailyDollarVolumeMinor: bigint | null,
): boolean {
  if (averageDailyDollarVolumeMinor === null) {
    return false;
  }
  return averageDailyDollarVolumeMinor < config.liquidityFloorUsdMinor;
}

export function toMultiAssetInstrumentRecord(
  config: HeliosUniverseInstrumentConfig,
  averageDailyDollarVolumeMinor: bigint | null,
): MultiAssetInstrumentRecord {
  const belowFloor = isBelowUniverseLiquidityFloor(config, averageDailyDollarVolumeMinor);
  const researchOnly = belowFloor;
  return Object.freeze({
    instrumentId: config.instrumentId,
    symbol: config.symbol,
    assetClass: config.assetClass,
    venueId: config.executionVenue === 'KRAKEN' ? 'kraken_spot' : 'alpaca',
    venueDisplayName: config.venueDisplayName,
    currency: config.currency,
    priceScale: config.priceScale,
    instrumentMode: researchOnly ? 'RESEARCH_ONLY' : 'TRADABLE',
    active: true,
    halted: false,
    researchOnly,
  });
}

export function evaluateUniverseInstrumentTradability(
  input: HeliosUniverseTradabilityInput,
): MarketTradabilityDecision | null {
  const config = findUniverseInstrumentConfig(input.universe, input.instrumentId);
  if (!config) {
    return null;
  }
  const instrument = toMultiAssetInstrumentRecord(config, input.averageDailyDollarVolumeMinor);
  const evaluationInput: MarketStateEvaluationInput = Object.freeze({
    instrument,
    observations: input.observations,
    sessionContract: input.sessionContract,
    now: input.now,
  });
  const dataQuality = assessMarketDataQuality(evaluationInput);
  return evaluateTradability({
    instrument,
    observations: input.observations,
    sessionContract: input.sessionContract,
    dataQuality,
  });
}