/**
 * Static multi-asset universe group constituents (instrument-master owned configuration).
 */

import type { HeliosMultiAssetExecutionVenue, HeliosMultiAssetSessionCalendarId, HeliosMultiAssetUniverseGroup } from './taxonomy.ts';
import { buildHeliosUniverseEquityInstrumentId } from './instrument-id.ts';

export type HeliosUniverseStaticEntrySeed = {
  readonly symbol: string;
  readonly venueMic: string;
  readonly venueDisplayName: string;
  readonly assetClass: string;
  readonly group: HeliosMultiAssetUniverseGroup;
  readonly executionVenue: HeliosMultiAssetExecutionVenue;
  readonly sessionCalendarId: HeliosMultiAssetSessionCalendarId;
  readonly minimumOrderSizeUnits: bigint;
  readonly quantityScale: number;
  readonly tickSizeMinor: bigint;
  readonly tickSizeScale: number;
  readonly liquidityFloorUsdMinor: bigint;
  readonly priceScale: number;
};

function equitySeed(
  input: Omit<HeliosUniverseStaticEntrySeed, 'assetClass' | 'executionVenue' | 'sessionCalendarId' | 'minimumOrderSizeUnits' | 'quantityScale' | 'tickSizeMinor' | 'tickSizeScale' | 'liquidityFloorUsdMinor' | 'priceScale'> & {
    readonly assetClass?: 'equity' | 'etf';
    readonly liquidityFloorUsdMinor?: bigint;
  },
): HeliosUniverseStaticEntrySeed {
  return Object.freeze({
    assetClass: input.assetClass ?? 'equity',
    executionVenue: 'ALPACA',
    sessionCalendarId: 'cal_nyse_equity',
    minimumOrderSizeUnits: 1n,
    quantityScale: 0,
    tickSizeMinor: 1n,
    tickSizeScale: 2,
    liquidityFloorUsdMinor: input.liquidityFloorUsdMinor ?? 5_000_000_00n,
    priceScale: 2,
    ...input,
  });
}

/** S&P 100 (OEX) engineering constituent set — grouped as US_LARGE_CAP. */
export const SP100_CONSTITUENT_SYMBOLS: readonly { readonly symbol: string; readonly venueMic: string; readonly venueDisplayName: string }[] =
  Object.freeze([
    { symbol: 'AAPL', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'ABBV', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'ABT', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'ACN', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'ADBE', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'AIG', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'AMD', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'AMAT', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'AMGN', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'AMT', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'AMZN', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'AVGO', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'AXP', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'BA', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'BAC', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'BK', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'BKNG', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'BLK', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'BMY', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'BRK.B', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'C', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'CAT', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'CL', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'CMCSA', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'COF', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'COP', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'COST', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'CRM', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'CSCO', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'CVS', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'CVX', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'DE', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'DHR', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'DIS', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'DUK', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'EMR', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'FDX', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'GD', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'GE', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'GILD', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'GM', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'GOOG', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'GOOGL', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'GS', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'HD', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'HON', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'IBM', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'INTC', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'INTU', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'ISRG', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'JNJ', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'JPM', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'KO', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'LIN', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'LLY', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'LMT', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'LOW', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'MA', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'MCD', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'MDLZ', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'MDT', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'MET', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'META', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'MMM', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'MO', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'MRK', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'MS', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'MSFT', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'NEE', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'NFLX', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'NKE', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'NOW', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'NVDA', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'ORCL', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'PEP', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'PFE', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'PG', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'PLTR', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'PM', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'QCOM', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'RTX', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'SBUX', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'SCHW', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'SO', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'SPG', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'T', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'TGT', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'TMO', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'TMUS', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'TSLA', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'TXN', venueMic: 'XNAS', venueDisplayName: 'NASDAQ' },
    { symbol: 'UNH', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'UNP', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'UPS', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'USB', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'V', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'VZ', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'WFC', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'WMT', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
    { symbol: 'XOM', venueMic: 'XNYS', venueDisplayName: 'New York Stock Exchange' },
  ]);

export function sp100UniverseSeeds(): readonly HeliosUniverseStaticEntrySeed[] {
  return Object.freeze(
    SP100_CONSTITUENT_SYMBOLS.map((row) =>
      equitySeed({
        symbol: row.symbol,
        venueMic: row.venueMic,
        venueDisplayName: row.venueDisplayName,
        group: 'US_LARGE_CAP',
      }),
    ),
  );
}

const ETF_ROW = (
  symbol: string,
  venueMic: string,
  venueDisplayName: string,
  group: HeliosMultiAssetUniverseGroup,
  liquidityFloorUsdMinor: bigint,
): HeliosUniverseStaticEntrySeed =>
  equitySeed({
    symbol,
    venueMic,
    venueDisplayName,
    assetClass: 'etf',
    group,
    liquidityFloorUsdMinor,
  });

export const STATIC_UNIVERSE_GROUP_SEEDS: Readonly<Record<Exclude<HeliosMultiAssetUniverseGroup, 'US_LARGE_CAP' | 'CRYPTO'>, readonly HeliosUniverseStaticEntrySeed[]>> =
  Object.freeze({
    SECTOR_ETF: Object.freeze([
      ETF_ROW('XLK', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 2_000_000_00n),
      ETF_ROW('XLF', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 2_000_000_00n),
      ETF_ROW('XLE', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 2_000_000_00n),
      ETF_ROW('XLV', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 2_000_000_00n),
      ETF_ROW('XLI', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 2_000_000_00n),
      ETF_ROW('XLY', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 2_000_000_00n),
      ETF_ROW('XLP', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 2_000_000_00n),
      ETF_ROW('XLU', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 2_000_000_00n),
      ETF_ROW('XLB', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 2_000_000_00n),
      ETF_ROW('XLRE', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 1_000_000_00n),
      ETF_ROW('XLC', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 1_000_000_00n),
      ETF_ROW('SMH', 'XNAS', 'NASDAQ', 'SECTOR_ETF', 2_000_000_00n),
      ETF_ROW('BOTZ', 'XNAS', 'NASDAQ', 'SECTOR_ETF', 500_000_00n),
      ETF_ROW('ITA', 'ARCX', 'NYSE Arca', 'SECTOR_ETF', 500_000_00n),
    ]),
    BROAD_ETF: Object.freeze([
      ETF_ROW('SPY', 'ARCX', 'NYSE Arca', 'BROAD_ETF', 20_000_000_00n),
      ETF_ROW('QQQ', 'XNAS', 'NASDAQ', 'BROAD_ETF', 10_000_000_00n),
      ETF_ROW('IWM', 'ARCX', 'NYSE Arca', 'BROAD_ETF', 3_000_000_00n),
      ETF_ROW('DIA', 'ARCX', 'NYSE Arca', 'BROAD_ETF', 1_000_000_00n),
    ]),
    INTERNATIONAL_ETF: Object.freeze([
      ETF_ROW('EFA', 'ARCX', 'NYSE Arca', 'INTERNATIONAL_ETF', 2_000_000_00n),
      ETF_ROW('EEM', 'ARCX', 'NYSE Arca', 'INTERNATIONAL_ETF', 2_000_000_00n),
      ETF_ROW('VWO', 'ARCX', 'NYSE Arca', 'INTERNATIONAL_ETF', 1_000_000_00n),
    ]),
    COMMODITY_ETF: Object.freeze([
      ETF_ROW('GLD', 'ARCX', 'NYSE Arca', 'COMMODITY_ETF', 2_000_000_00n),
      ETF_ROW('SLV', 'ARCX', 'NYSE Arca', 'COMMODITY_ETF', 1_000_000_00n),
      ETF_ROW('DBC', 'ARCX', 'NYSE Arca', 'COMMODITY_ETF', 500_000_00n),
      ETF_ROW('USO', 'ARCX', 'NYSE Arca', 'COMMODITY_ETF', 1_000_000_00n),
      ETF_ROW('UNG', 'ARCX', 'NYSE Arca', 'COMMODITY_ETF', 500_000_00n),
    ]),
    BOND_ETF: Object.freeze([
      ETF_ROW('BIL', 'ARCX', 'NYSE Arca', 'BOND_ETF', 500_000_00n),
      ETF_ROW('SHY', 'XNAS', 'NASDAQ', 'BOND_ETF', 500_000_00n),
      ETF_ROW('IEF', 'XNAS', 'NASDAQ', 'BOND_ETF', 500_000_00n),
      ETF_ROW('TLT', 'XNAS', 'NASDAQ', 'BOND_ETF', 1_000_000_00n),
      ETF_ROW('LQD', 'ARCX', 'NYSE Arca', 'BOND_ETF', 1_000_000_00n),
      ETF_ROW('HYG', 'ARCX', 'NYSE Arca', 'BOND_ETF', 1_000_000_00n),
    ]),
  });

export function instrumentIdForUniverseSeed(seed: HeliosUniverseStaticEntrySeed): string {
  return buildHeliosUniverseEquityInstrumentId({ symbol: seed.symbol, venueMic: seed.venueMic });
}