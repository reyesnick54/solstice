import { asJurisdiction } from '../../../domain/src/jurisdiction.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import {
  SKYREY_COIN_NATIVE_ASSET_ID,
  SKYREY_MOONREY_MARKET_ID,
  SKYREY_SIMULATION_USD_MARKET_ID,
  SKYREY_SUNREY_MARKET_ID,
  isSkyReySpotMarketId,
} from '../../../market-surveillance/src/skyrey/markets.ts';
import type { ExchangeMarketId } from '../ids.ts';
import { MOONREY_COIN_NATIVE_ASSET_ID, SUNREY_COIN_NATIVE_ASSET_ID, asExchangeMarketId } from '../ids.ts';
import { NATIVE_ASSET_PRECISION } from '../native-clearing/markets.ts';
import type { NativeMarketConfiguration } from '../prism-native-liquidity/types.ts';

export {
  SKYREY_COIN_NATIVE_ASSET_ID,
  SKYREY_MOONREY_MARKET_ID,
  SKYREY_SIMULATION_USD_MARKET_ID,
  SKYREY_SPOT_MARKET_IDS,
  SKYREY_SPOT_MARKET_SYMBOLS,
  SKYREY_SUNREY_MARKET_ID,
  isSkyReySpotMarketId,
} from '../../../market-surveillance/src/skyrey/markets.ts';

export const SKYREY_COIN_NATIVE_LISTING_ID = 'listing:skyrey-coin-native' as const;

const GOVERNANCE: NativeMarketConfiguration['governanceApprovals'] = Object.freeze([
  {
    approvalId: 'gov_skyrey_spot_listing_v1',
    approvedAt: asUtcInstant('2026-12-01T00:00:00.000Z'),
    approverRole: 'MARKET_GOVERNANCE',
  },
]);

function skyreySpotConfig(marketId: ExchangeMarketId, quote: string): NativeMarketConfiguration {
  return Object.freeze({
    marketId,
    baseNativeAsset: SKYREY_COIN_NATIVE_ASSET_ID,
    quoteAsset: quote,
    pricePrecision: NATIVE_ASSET_PRECISION,
    quantityPrecision: NATIVE_ASSET_PRECISION,
    minimumOrderSize: 1n,
    maximumOrderSize: 10n ** 24n,
    supportedExecutionMethods: Object.freeze(['CENTRAL_LIMIT_ORDER_BOOK', 'INSTITUTIONAL_RFQ'] as const),
    operatingStatus: 'CONTINUOUS',
    liquidityQualificationRequirements: Object.freeze([
      'BENEFICIAL_OWNERSHIP_VERIFIED',
      'SEGREGATED_INVENTORY',
      'RELEASED_SKYREY_ONLY',
      'NO_DERIVATIVES',
    ]),
    marketRiskLimits: Object.freeze({
      maxOpenInterest: 10n ** 30n,
      maxOrderRatePerSecond: 100n,
      maxPriceDeviationBps: 2_500n,
    }),
    surveillanceConfigurationId: 'surv_skyrey_spot_v1',
    jurisdiction: asJurisdiction('GB'),
    governanceApprovals: GOVERNANCE,
  });
}

/** Approved SkyRey spot markets (SKY/SUN, SKY/MOON, SKY/SIMULATION_USD). Spot only. */
export function approvedSkyReySpotMarketConfigurations(): readonly NativeMarketConfiguration[] {
  return Object.freeze([
    skyreySpotConfig(asExchangeMarketId(SKYREY_SUNREY_MARKET_ID), SUNREY_COIN_NATIVE_ASSET_ID),
    skyreySpotConfig(asExchangeMarketId(SKYREY_MOONREY_MARKET_ID), MOONREY_COIN_NATIVE_ASSET_ID),
    skyreySpotConfig(asExchangeMarketId(SKYREY_SIMULATION_USD_MARKET_ID), 'SIMULATION_USD'),
  ]);
}

export function skyreySpotMarketConfiguration(marketId: string): NativeMarketConfiguration | null {
  if (!isSkyReySpotMarketId(marketId)) {
    return null;
  }
  return approvedSkyReySpotMarketConfigurations().find((row) => row.marketId === marketId) ?? null;
}