/**
 * EDGAR CIK mappings for the HELIOS equities observation universe.
 */

export type HeliosPublicEquityIssuer = {
  readonly canonicalEntityId: string;
  readonly cik: string;
  readonly ticker: string;
  readonly legalName: string;
};

export const HELIOS_PUBLIC_EQUITY_UNIVERSE: readonly HeliosPublicEquityIssuer[] = Object.freeze([
  Object.freeze({
    canonicalEntityId: 'entity.sec:0000320193',
    cik: '0000320193',
    ticker: 'AAPL',
    legalName: 'Apple Inc.',
  }),
  Object.freeze({
    canonicalEntityId: 'entity.sec:0001045810',
    cik: '0001045810',
    ticker: 'NVDA',
    legalName: 'NVIDIA CORP',
  }),
  Object.freeze({
    canonicalEntityId: 'entity.sec:0000884394',
    cik: '0000884394',
    ticker: 'SPY',
    legalName: 'SPDR S&P 500 ETF TRUST',
  }),
  Object.freeze({
    canonicalEntityId: 'entity.sec:0001067839',
    cik: '0001067839',
    ticker: 'QQQ',
    legalName: 'INVESCO QQQ TRUST, SERIES 1',
  }),
]);