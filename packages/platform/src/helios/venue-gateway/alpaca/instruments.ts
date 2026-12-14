/**
 * Alpaca instruments HELIOS may trade (US equities/ETFs and crypto), with wire metadata.
 */

export type AlpacaInstrument = {
  readonly instrumentId: 'SPY_USD' | 'BTC_USD' | 'ETH_USD';
  /** Symbol sent to Alpaca (`SPY` or `BTC/USD`). */
  readonly symbol: string;
  readonly assetClass: 'us_equity' | 'crypto';
  readonly quoteCurrency: 'USD';
  /** Quantity units are 10^-lotDecimals of the base asset. */
  readonly lotDecimals: number;
  readonly orderMinUnits: bigint;
};

export const QUOTE_MINOR_DECIMALS = 2;

export const ALPACA_INSTRUMENTS: Readonly<Record<AlpacaInstrument['instrumentId'], AlpacaInstrument>> = Object.freeze({
  SPY_USD: Object.freeze({
    instrumentId: 'SPY_USD',
    symbol: 'SPY',
    assetClass: 'us_equity',
    quoteCurrency: 'USD',
    lotDecimals: 4,
    orderMinUnits: 100n, // 0.0100 share (Alpaca supports fractional equities)
  }),
  BTC_USD: Object.freeze({
    instrumentId: 'BTC_USD',
    symbol: 'BTC/USD',
    assetClass: 'crypto',
    quoteCurrency: 'USD',
    lotDecimals: 8,
    orderMinUnits: 10_000n, // 0.0001 BTC
  }),
  ETH_USD: Object.freeze({
    instrumentId: 'ETH_USD',
    symbol: 'ETH/USD',
    assetClass: 'crypto',
    quoteCurrency: 'USD',
    lotDecimals: 8,
    orderMinUnits: 1_000_000n, // 0.01 ETH
  }),
});

export function alpacaInstrument(instrumentId: string): AlpacaInstrument | null {
  if (instrumentId === 'SPY_USD' || instrumentId === 'BTC_USD' || instrumentId === 'ETH_USD') {
    return ALPACA_INSTRUMENTS[instrumentId];
  }
  return null;
}

export function alpacaInstrumentBySymbol(symbol: string): AlpacaInstrument | null {
  for (const instrument of Object.values(ALPACA_INSTRUMENTS)) {
    if (instrument.symbol === symbol) return instrument;
  }
  return null;
}