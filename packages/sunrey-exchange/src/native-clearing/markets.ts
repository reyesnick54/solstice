import { isNativeTradingAllowlisted } from '@solstice/sunrey-chain/closed-native-economy';
import {
  asExchangeMarketId,
  asListingId,
  MOONREY_COIN_NATIVE_ASSET_ID,
  SIMULATION_USD_QUOTE_ASSET_ID,
  SKYREY_COIN_NATIVE_ASSET_ID,
  SKYREY_COIN_SIMULATION_USD_MARKET_ID,
  SKYREY_MOONREY_MARKET_ID,
  SKYREY_SUNREY_MARKET_ID,
  SUNREY_COIN_NATIVE_ASSET_ID,
  SUNREY_MOONREY_MARKET_ID,
} from '../ids.ts';
import { NATIVE_FEE_POLICY, NATIVE_SETTLEMENT_POLICY, NATIVE_TICKER_STATUS, type MarketDefinition } from './types.ts';

export const NATIVE_ASSET_PRECISION = 6;
export const NATIVE_QUANTITY_INCREMENT = 1n;
export const NATIVE_PRICE_INCREMENT = 1n;
export const NATIVE_MINIMUM_QUANTITY = 1n;
export const NATIVE_MAXIMUM_QUANTITY = 10n ** 38n - 1n;

export function skyreySimulationUsdMarket(): MarketDefinition {
  return Object.freeze({
    marketId: SKYREY_COIN_SIMULATION_USD_MARKET_ID,
    baseAsset: SKYREY_COIN_NATIVE_ASSET_ID,
    quoteAsset: SIMULATION_USD_QUOTE_ASSET_ID,
    quantityIncrement: NATIVE_QUANTITY_INCREMENT,
    priceIncrement: NATIVE_PRICE_INCREMENT,
    minimumQuantity: NATIVE_MINIMUM_QUANTITY,
    maximumQuantity: NATIVE_MAXIMUM_QUANTITY,
    feePolicy: NATIVE_FEE_POLICY,
    settlementPolicy: NATIVE_SETTLEMENT_POLICY,
    listingVersion: 1,
    status: 'SIMULATION_LISTED',
    tickerStatus: NATIVE_TICKER_STATUS,
  });
}

export function sunreyMoonreyMarket(): MarketDefinition {
  return Object.freeze({
    marketId: SUNREY_MOONREY_MARKET_ID,
    baseAsset: SUNREY_COIN_NATIVE_ASSET_ID,
    quoteAsset: MOONREY_COIN_NATIVE_ASSET_ID,
    quantityIncrement: NATIVE_QUANTITY_INCREMENT,
    priceIncrement: NATIVE_PRICE_INCREMENT,
    minimumQuantity: NATIVE_MINIMUM_QUANTITY,
    maximumQuantity: NATIVE_MAXIMUM_QUANTITY,
    feePolicy: NATIVE_FEE_POLICY,
    settlementPolicy: NATIVE_SETTLEMENT_POLICY,
    listingVersion: 1,
    status: 'SIMULATION_LISTED',
    tickerStatus: NATIVE_TICKER_STATUS,
  });
}

export function nativeListingIds(): { readonly base: ReturnType<typeof asListingId>; readonly quote: ReturnType<typeof asListingId> } {
  return {
    base: asListingId('listing:sunrey-coin-native'),
    quote: asListingId('listing:moonrey-coin-native'),
  };
}

export function isCanonicalNativeMarket(marketId: string): boolean {
  return (
    marketId === SUNREY_MOONREY_MARKET_ID ||
    marketId === SKYREY_COIN_SIMULATION_USD_MARKET_ID ||
    marketId === SKYREY_SUNREY_MARKET_ID ||
    marketId === SKYREY_MOONREY_MARKET_ID ||
    marketId === asExchangeMarketId(marketId)
  );
}

export function isSkyreySimulationUsdMarket(marketId: string): boolean {
  return marketId === SKYREY_COIN_SIMULATION_USD_MARKET_ID;
}

export function requireCanonicalAssetId(assetId: string): string {
  if (
    assetId === SIMULATION_USD_QUOTE_ASSET_ID ||
    isNativeTradingAllowlisted(assetId)
  ) {
    return assetId;
  }
  throw new TypeError(`canonical native asset id required, got ${assetId}`);
}

export function skyreySunreyMarket(): MarketDefinition {
  return Object.freeze({
    marketId: SKYREY_SUNREY_MARKET_ID,
    baseAsset: SKYREY_COIN_NATIVE_ASSET_ID,
    quoteAsset: SUNREY_COIN_NATIVE_ASSET_ID,
    quantityIncrement: NATIVE_QUANTITY_INCREMENT,
    priceIncrement: NATIVE_PRICE_INCREMENT,
    minimumQuantity: NATIVE_MINIMUM_QUANTITY,
    maximumQuantity: NATIVE_MAXIMUM_QUANTITY,
    feePolicy: NATIVE_FEE_POLICY,
    settlementPolicy: NATIVE_SETTLEMENT_POLICY,
    listingVersion: 1,
    status: 'SIMULATION_LISTED',
    tickerStatus: NATIVE_TICKER_STATUS,
  });
}

export function skyreyMoonreyMarket(): MarketDefinition {
  return Object.freeze({
    marketId: SKYREY_MOONREY_MARKET_ID,
    baseAsset: SKYREY_COIN_NATIVE_ASSET_ID,
    quoteAsset: MOONREY_COIN_NATIVE_ASSET_ID,
    quantityIncrement: NATIVE_QUANTITY_INCREMENT,
    priceIncrement: NATIVE_PRICE_INCREMENT,
    minimumQuantity: NATIVE_MINIMUM_QUANTITY,
    maximumQuantity: NATIVE_MAXIMUM_QUANTITY,
    feePolicy: NATIVE_FEE_POLICY,
    settlementPolicy: NATIVE_SETTLEMENT_POLICY,
    listingVersion: 1,
    status: 'SIMULATION_LISTED',
    tickerStatus: NATIVE_TICKER_STATUS,
  });
}

export function simulationListedNativeMarkets(): readonly MarketDefinition[] {
  return Object.freeze([
    sunreyMoonreyMarket(),
    skyreySimulationUsdMarket(),
    skyreySunreyMarket(),
    skyreyMoonreyMarket(),
  ]);
}