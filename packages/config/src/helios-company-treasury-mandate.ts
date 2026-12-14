/**
 * Conservative starting limits for HELIOS company-treasury trading mandates.
 * Approvers must deliberately raise these; they are not production-sized defaults.
 */

export type HeliosCompanyTreasuryOrderType = 'MARKET' | 'LIMIT' | 'STOP' | 'STOP_LIMIT';

export type HeliosCompanyTreasuryTradingHoursWindow = {
  /** 0 = Sunday … 6 = Saturday */
  readonly weekdays: readonly number[];
  /** Minutes from UTC midnight, 0–1439 */
  readonly startMinuteOfDayUtc: number;
  readonly endMinuteOfDayUtc: number;
};

export type HeliosCompanyTreasuryMandateLimits = {
  readonly totalCapitalCapMinor: bigint;
  readonly perInstrumentCapMinor: bigint;
  readonly perAssetClassCapMinor: bigint;
  readonly perStrategyCapMinor: bigint;
  readonly maxOpenOrders: number;
  readonly maxDailyLossMinor: bigint;
  /** Integer basis points from equity peak (500 = 5%). */
  readonly maxDrawdownFromPeakBps: number;
  /** Integer basis points of total deployed capital (2000 = 20%). */
  readonly maxCryptoShareBps: number;
  readonly allowedUniverseGroups: readonly string[];
  readonly allowedOrderTypes: readonly HeliosCompanyTreasuryOrderType[];
  readonly tradingHours: readonly HeliosCompanyTreasuryTradingHoursWindow[];
  readonly currency: string;
};

/** Minimum completed paper-trading days before a desk may switch to a live venue. */
export const DEFAULT_HELIOS_PAPER_TO_LIVE_MIN_TRADING_DAYS = 30;

/**
 * Starting mandate envelope for SunRey company-treasury HELIOS desks (USD minor units).
 * Capital cap $100, daily loss halt $5, 5% drawdown, tight position caps.
 */
export const DEFAULT_HELIOS_COMPANY_TREASURY_MANDATE_LIMITS: HeliosCompanyTreasuryMandateLimits = Object.freeze({
  totalCapitalCapMinor: 10_000n,
  perInstrumentCapMinor: 5_000n,
  perAssetClassCapMinor: 8_000n,
  perStrategyCapMinor: 8_000n,
  maxOpenOrders: 3,
  maxDailyLossMinor: 500n,
  maxDrawdownFromPeakBps: 500,
  maxCryptoShareBps: 2_000,
  allowedUniverseGroups: Object.freeze(['us_etf_core']),
  allowedOrderTypes: Object.freeze(['MARKET', 'LIMIT'] as const),
  tradingHours: Object.freeze([
    Object.freeze({
      weekdays: Object.freeze([1, 2, 3, 4, 5]),
      startMinuteOfDayUtc: 14 * 60 + 30,
      endMinuteOfDayUtc: 21 * 60,
    }),
  ]),
  currency: 'USD',
});