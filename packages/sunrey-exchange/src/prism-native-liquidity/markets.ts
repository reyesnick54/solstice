import { asJurisdiction } from '../../../domain/src/jurisdiction.ts';
import type { ExchangeMarketId } from '../ids.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import {
  MOONREY_COIN_NATIVE_ASSET_ID,
  MOONREY_COIN_USD_MARKET_ID,
  SKYREY_COIN_NATIVE_ASSET_ID,
  SKYREY_COIN_USD_MARKET_ID,
  SKYREY_MOONREY_MARKET_ID,
  SKYREY_SUNREY_MARKET_ID,
  SUNREY_COIN_NATIVE_ASSET_ID,
  SUNREY_COIN_USD_MARKET_ID,
  SUNREY_MOONREY_MARKET_ID,
} from '../ids.ts';
import { NATIVE_ASSET_PRECISION } from '../native-clearing/markets.ts';
import type { NativeMarketConfiguration } from './types.ts';

const GOVERNANCE: NativeMarketConfiguration['governanceApprovals'] = Object.freeze([
  {
    approvalId: 'gov_native_liquidity_src_mr_v1',
    approvedAt: asUtcInstant('2026-11-01T00:00:00.000Z'),
    approverRole: 'MARKET_GOVERNANCE',
  },
]);

function baseConfig(
  marketId: ExchangeMarketId,
  base: string,
  quote: string,
  executionMethods: NativeMarketConfiguration['supportedExecutionMethods'],
): NativeMarketConfiguration {
  return Object.freeze({
    marketId,
    baseNativeAsset: base,
    quoteAsset: quote,
    pricePrecision: NATIVE_ASSET_PRECISION,
    quantityPrecision: NATIVE_ASSET_PRECISION,
    minimumOrderSize: 1n,
    maximumOrderSize: 10n ** 24n,
    supportedExecutionMethods: executionMethods,
    operatingStatus: 'CONTINUOUS',
    liquidityQualificationRequirements: Object.freeze([
      'BENEFICIAL_OWNERSHIP_VERIFIED',
      'SEGREGATED_INVENTORY',
      'MANDATE_ON_FILE',
      'NO_PRICE_APPRECIATION_TARGET',
    ]),
    marketRiskLimits: Object.freeze({
      maxOpenInterest: 10n ** 30n,
      maxOrderRatePerSecond: 100n,
      maxPriceDeviationBps: 2_500n,
    }),
    surveillanceConfigurationId: 'surv_native_coin_v1',
    jurisdiction: asJurisdiction('GB'),
    governanceApprovals: GOVERNANCE,
  });
}

/** Approved native cryptocurrency markets (simulation / testnet profiles). */
export function approvedNativeMarketConfigurations(): readonly NativeMarketConfiguration[] {
  return Object.freeze([
    baseConfig(SUNREY_MOONREY_MARKET_ID, SUNREY_COIN_NATIVE_ASSET_ID, MOONREY_COIN_NATIVE_ASSET_ID, [
      'CENTRAL_LIMIT_ORDER_BOOK',
      'INSTITUTIONAL_RFQ',
      'PERIODIC_BATCH_AUCTION',
      'AUTHORIZED_BILATERAL_INSTITUTIONAL',
    ]),
    baseConfig(SKYREY_SUNREY_MARKET_ID, SKYREY_COIN_NATIVE_ASSET_ID, SUNREY_COIN_NATIVE_ASSET_ID, [
      'CENTRAL_LIMIT_ORDER_BOOK',
      'INSTITUTIONAL_RFQ',
    ]),
    baseConfig(SKYREY_MOONREY_MARKET_ID, SKYREY_COIN_NATIVE_ASSET_ID, MOONREY_COIN_NATIVE_ASSET_ID, [
      'CENTRAL_LIMIT_ORDER_BOOK',
      'INSTITUTIONAL_RFQ',
    ]),
    baseConfig(SUNREY_COIN_USD_MARKET_ID, SUNREY_COIN_NATIVE_ASSET_ID, 'SIMULATION_USD', [
      'CENTRAL_LIMIT_ORDER_BOOK',
      'INSTITUTIONAL_RFQ',
    ]),
    baseConfig(SKYREY_COIN_USD_MARKET_ID, SKYREY_COIN_NATIVE_ASSET_ID, 'SIMULATION_USD', [
      'CENTRAL_LIMIT_ORDER_BOOK',
      'INSTITUTIONAL_RFQ',
    ]),
    baseConfig(MOONREY_COIN_USD_MARKET_ID, MOONREY_COIN_NATIVE_ASSET_ID, 'SIMULATION_USD', [
      'CENTRAL_LIMIT_ORDER_BOOK',
      'INSTITUTIONAL_RFQ',
      'PERIODIC_BATCH_AUCTION',
    ]),
  ]);
}

export function nativeMarketConfiguration(marketId: string): NativeMarketConfiguration | null {
  return approvedNativeMarketConfigurations().find((row) => row.marketId === marketId) ?? null;
}

export function assertApprovedNativeMarket(marketId: string): NativeMarketConfiguration {
  const config = nativeMarketConfiguration(marketId);
  if (!config) {
    throw new TypeError(`market ${marketId} is not an approved native simulation market`);
  }
  return config;
}

export function executionMethodSupported(
  config: NativeMarketConfiguration,
  method: NativeMarketConfiguration['supportedExecutionMethods'][number],
): boolean {
  return config.supportedExecutionMethods.includes(method);
}