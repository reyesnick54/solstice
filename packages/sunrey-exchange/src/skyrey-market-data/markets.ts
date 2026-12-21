import { asExchangeMarketId } from '../ids.ts';
import {
  SKRC_USD_ALPHA_MARKET_ID,
  SKYREY_COIN_NATIVE_ASSET_ID,
  SKYREY_COIN_USD_MARKET_ID,
} from '../ids.ts';
import { SIMULATION_USD_CASH_ASSET_ID } from '../ids.ts';
import type { MarketDefinition } from '../native-clearing/types.ts';
import { NATIVE_FEE_POLICY, NATIVE_SETTLEMENT_POLICY, NATIVE_TICKER_STATUS } from '../native-clearing/types.ts';

/** Simulation-only SkyRey / SIMULATION_USD spot market (I1 — no civic score fields). */
export function skyreySimulationUsdMarket(): MarketDefinition {
  return Object.freeze({
    marketId: SKYREY_COIN_USD_MARKET_ID,
    baseAsset: SKYREY_COIN_NATIVE_ASSET_ID,
    quoteAsset: 'SIMULATION_USD',
    quantityIncrement: 1n,
    priceIncrement: 1n,
    minimumQuantity: 1n,
    maximumQuantity: 10n ** 38n - 1n,
    feePolicy: NATIVE_FEE_POLICY,
    settlementPolicy: NATIVE_SETTLEMENT_POLICY,
    listingVersion: 1,
    status: 'SIMULATION_LISTED',
    tickerStatus: NATIVE_TICKER_STATUS,
  });
}

export function skyreyAlphaMarketRefs(): readonly string[] {
  return Object.freeze([SKRC_USD_ALPHA_MARKET_ID, SKYREY_COIN_USD_MARKET_ID]);
}

export function resolveSkyreyMarketId(ref: string): ReturnType<typeof asExchangeMarketId> | null {
  const normalized = ref.trim();
  if (
    normalized === SKYREY_COIN_USD_MARKET_ID ||
    normalized === SKRC_USD_ALPHA_MARKET_ID ||
    normalized === 'SKRC-USD' ||
    normalized === 'SKYREY_COIN-USD'
  ) {
    return SKRC_USD_ALPHA_MARKET_ID;
  }
  return null;
}

export const SKYREY_MARKET_DATA_QUOTE_ASSET = SIMULATION_USD_CASH_ASSET_ID;