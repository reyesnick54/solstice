/**
 * Instrument universes for HELIOS production rule strategies.
 * Bucket tags (SECTOR_ETF, etc.) are selection taxonomy — not execution symbols alone.
 */

import { CRYPTO_BTC_USD_ASSET_ID, CRYPTO_ETH_USD_ASSET_ID } from '../multi-asset/constants.ts';

export const ETF_BUCKET_TAGS = Object.freeze([
  'SECTOR_ETF',
  'BROAD_ETF',
  'INTERNATIONAL_ETF',
  'COMMODITY_ETF',
  'BOND_ETF',
] as const);

export type EtfBucketTag = (typeof ETF_BUCKET_TAGS)[number];

/** T-bill cash parking vehicle. */
export const CASH_SWEEP_INSTRUMENT_BIL = 'SECURITY:US:BIL:ARCX' as const;

export const BROAD_ETF_INSTRUMENTS = Object.freeze([
  'SECURITY:US:SPY:ARCX',
  'SECURITY:US:QQQ:XNAS',
] as const);

export const SECTOR_ETF_INSTRUMENTS = Object.freeze([
  'SECURITY:US:XLF:ARCX',
  'SECURITY:US:XLK:ARCX',
  'SECURITY:US:XLE:ARCX',
  'SECURITY:US:XLV:ARCX',
  'SECURITY:US:XLY:ARCX',
  'SECURITY:US:XLP:ARCX',
  'SECURITY:US:XLI:ARCX',
  'SECURITY:US:XLB:ARCX',
  'SECURITY:US:XLU:ARCX',
  'SECURITY:US:XLRE:ARCX',
  'SECURITY:US:XLC:ARCX',
] as const);

export const INTERNATIONAL_ETF_INSTRUMENTS = Object.freeze([
  'SECURITY:US:EFA:ARCX',
  'SECURITY:US:EEM:ARCX',
] as const);

export const COMMODITY_ETF_INSTRUMENTS = Object.freeze([
  'SECURITY:US:GLD:ARCX',
  'SECURITY:US:USO:ARCX',
] as const);

export const BOND_ETF_INSTRUMENTS = Object.freeze([
  'SECURITY:US:AGG:ARCX',
  'SECURITY:US:TLT:ARCX',
] as const);

export const MULTI_ASSET_TREND_UNIVERSE = Object.freeze([
  ...SECTOR_ETF_INSTRUMENTS,
  ...BROAD_ETF_INSTRUMENTS,
  ...INTERNATIONAL_ETF_INSTRUMENTS,
  ...COMMODITY_ETF_INSTRUMENTS,
  ...BOND_ETF_INSTRUMENTS,
] as const);

export const SECTOR_ROTATION_UNIVERSE = Object.freeze([...SECTOR_ETF_INSTRUMENTS] as const);

export const CRYPTO_SOL_USD_ASSET_ID = 'CRYPTO:SOL:solana:native:USD' as const;
export const CRYPTO_XRP_USD_ASSET_ID = 'CRYPTO:XRP:ripple:native:USD' as const;

export const CRYPTO_MOMENTUM_UNIVERSE = Object.freeze([
  CRYPTO_BTC_USD_ASSET_ID,
  CRYPTO_ETH_USD_ASSET_ID,
  CRYPTO_SOL_USD_ASSET_ID,
  CRYPTO_XRP_USD_ASSET_ID,
] as const);

export const US_LARGE_CAP_INSTRUMENTS = Object.freeze([
  'SECURITY:US:AAPL:XNAS',
  'SECURITY:US:MSFT:XNAS',
  'SECURITY:US:NVDA:XNAS',
  'SECURITY:US:GOOGL:XNAS',
  'SECURITY:US:AMZN:XNAS',
] as const);

export function etfBucketForInstrument(instrumentId: string): EtfBucketTag | null {
  if ((BROAD_ETF_INSTRUMENTS as readonly string[]).includes(instrumentId)) {
    return 'BROAD_ETF';
  }
  if ((SECTOR_ETF_INSTRUMENTS as readonly string[]).includes(instrumentId)) {
    return 'SECTOR_ETF';
  }
  if ((INTERNATIONAL_ETF_INSTRUMENTS as readonly string[]).includes(instrumentId)) {
    return 'INTERNATIONAL_ETF';
  }
  if ((COMMODITY_ETF_INSTRUMENTS as readonly string[]).includes(instrumentId)) {
    return 'COMMODITY_ETF';
  }
  if ((BOND_ETF_INSTRUMENTS as readonly string[]).includes(instrumentId)) {
    return 'BOND_ETF';
  }
  return null;
}