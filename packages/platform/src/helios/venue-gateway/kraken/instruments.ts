/**
 * Kraken spot instruments HELIOS may trade, with the wire metadata the adapter needs.
 *
 * Values come from Kraken's public AssetPairs response as documented. They are
 * re-verified against the live AssetPairs response by the readiness check before
 * any order is sent, and a mismatch fails readiness.
 */

export type KrakenInstrument = {
  /** SunRey instrument id used across HELIOS. */
  readonly instrumentId: 'BTC_USD' | 'ETH_USD';
  /** Kraken altname used in AddOrder `pair`. */
  readonly pair: string;
  /** Key Kraken uses in Ticker / AssetPairs results. */
  readonly resultKey: string;
  readonly baseAsset: string;
  readonly quoteAsset: string;
  readonly quoteCurrency: 'USD';
  /** Volume decimals (lot_decimals). Quantity units are 10^-lotDecimals of the base asset. */
  readonly lotDecimals: number;
  /** Price decimals accepted by Kraken for this pair (pair_decimals). */
  readonly priceDecimals: number;
  /** Minimum order size in base quantity units (ordermin x 10^lotDecimals). */
  readonly orderMinUnits: bigint;
};

/** USD minor units are cents. */
export const QUOTE_MINOR_DECIMALS = 2;

export const KRAKEN_INSTRUMENTS: Readonly<Record<KrakenInstrument['instrumentId'], KrakenInstrument>> = Object.freeze({
  BTC_USD: Object.freeze({
    instrumentId: 'BTC_USD',
    pair: 'XBTUSD',
    resultKey: 'XXBTZUSD',
    baseAsset: 'XXBT',
    quoteAsset: 'ZUSD',
    quoteCurrency: 'USD',
    lotDecimals: 8,
    priceDecimals: 1,
    orderMinUnits: 10_000n, // 0.0001 BTC
  }),
  ETH_USD: Object.freeze({
    instrumentId: 'ETH_USD',
    pair: 'ETHUSD',
    resultKey: 'XETHZUSD',
    baseAsset: 'XETH',
    quoteAsset: 'ZUSD',
    quoteCurrency: 'USD',
    lotDecimals: 8,
    priceDecimals: 2,
    orderMinUnits: 1_000_000n, // 0.01 ETH
  }),
});

export function krakenInstrument(instrumentId: string): KrakenInstrument | null {
  if (instrumentId === 'BTC_USD' || instrumentId === 'ETH_USD') {
    return KRAKEN_INSTRUMENTS[instrumentId];
  }
  return null;
}

export function krakenInstrumentByPair(pair: string): KrakenInstrument | null {
  for (const instrument of Object.values(KRAKEN_INSTRUMENTS)) {
    if (instrument.pair === pair || instrument.resultKey === pair) return instrument;
  }
  return null;
}
