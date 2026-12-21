/** SkyRey spot market identifiers (development / simulation / testnet only). */
export const SKYREY_COIN_NATIVE_ASSET_ID = 'SKYREY_COIN' as const;

export const SKYREY_SUNREY_MARKET_ID = 'market:skyrey-coin-sunrey-coin-native' as const;
export const SKYREY_MOONREY_MARKET_ID = 'market:skyrey-coin-moonrey-coin-native' as const;
export const SKYREY_SIMULATION_USD_MARKET_ID = 'market:skyrey-coin-usd-simulation' as const;

export const SKYREY_SPOT_MARKET_IDS = Object.freeze([
  SKYREY_SUNREY_MARKET_ID,
  SKYREY_MOONREY_MARKET_ID,
  SKYREY_SIMULATION_USD_MARKET_ID,
] as const);

export const SKYREY_SPOT_MARKET_SYMBOLS = Object.freeze({
  [SKYREY_SUNREY_MARKET_ID]: 'SKY/SUN',
  [SKYREY_MOONREY_MARKET_ID]: 'SKY/MOON',
  [SKYREY_SIMULATION_USD_MARKET_ID]: 'SKY/SIMULATION_USD',
} as const satisfies Record<(typeof SKYREY_SPOT_MARKET_IDS)[number], string>);

export function isSkyReySpotMarketId(marketId: string): boolean {
  return (SKYREY_SPOT_MARKET_IDS as readonly string[]).includes(marketId);
}