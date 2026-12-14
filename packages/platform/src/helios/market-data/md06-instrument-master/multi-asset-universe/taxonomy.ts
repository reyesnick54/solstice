/**
 * MD06 multi-asset research/trade universe — taxonomy (deterministic classification only).
 */

export const HELIOS_MD06_MULTI_ASSET_UNIVERSE_SCHEMA =
  'sunrey.helios.market-data.instrument-master.multi-asset-universe.v1' as const;

export const HELIOS_MULTI_ASSET_UNIVERSE_GROUPS = [
  'US_LARGE_CAP',
  'SECTOR_ETF',
  'BROAD_ETF',
  'INTERNATIONAL_ETF',
  'COMMODITY_ETF',
  'BOND_ETF',
  'CRYPTO',
] as const;
export type HeliosMultiAssetUniverseGroup = (typeof HELIOS_MULTI_ASSET_UNIVERSE_GROUPS)[number];

/** Connected execution venue for HELIOS live wiring (market data + orders). */
export const HELIOS_MULTI_ASSET_EXECUTION_VENUES = ['ALPACA', 'KRAKEN'] as const;
export type HeliosMultiAssetExecutionVenue = (typeof HELIOS_MULTI_ASSET_EXECUTION_VENUES)[number];

export const HELIOS_MULTI_ASSET_SESSION_CALENDARS = [
  'cal_nyse_equity',
  'cal_crypto_24_7',
] as const;
export type HeliosMultiAssetSessionCalendarId = (typeof HELIOS_MULTI_ASSET_SESSION_CALENDARS)[number];

export const HELIOS_CRYPTO_CORE_ASSETS = ['BTC', 'ETH', 'SOL', 'XRP'] as const;
export type HeliosCryptoCoreAsset = (typeof HELIOS_CRYPTO_CORE_ASSETS)[number];

export const HELIOS_CRYPTO_UNIVERSE_SIZE = 10 as const;