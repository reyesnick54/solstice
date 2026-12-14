export type AlpacaInstrument = {
  readonly instrumentId: string;
  readonly symbol: string;
  readonly qtyDecimals: number;
  readonly priceDecimals: number;
  readonly orderMinUnits: bigint;
};

export const ALPACA_INSTRUMENTS = Object.freeze({
  SPY_USD: Object.freeze({
    instrumentId: 'SPY_USD',
    symbol: 'SPY',
    qtyDecimals: 4,
    priceDecimals: 2,
    orderMinUnits: 10_000n, // 1.0 share
  }),
  QQQ_USD: Object.freeze({
    instrumentId: 'QQQ_USD',
    symbol: 'QQQ',
    qtyDecimals: 4,
    priceDecimals: 2,
    orderMinUnits: 10_000n,
  }),
} satisfies Record<string, AlpacaInstrument>);

export function alpacaInstrument(instrumentId: string): AlpacaInstrument | undefined {
  return ALPACA_INSTRUMENTS[instrumentId as keyof typeof ALPACA_INSTRUMENTS];
}