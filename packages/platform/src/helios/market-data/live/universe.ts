/**
 * HELIOS live market-data instrument universe (placeholder until H1.5).
 * Combines M05 equities/ETFs and M06 crypto spot references.
 */

export const HELIOS_LIVE_MARKET_DATA_UNIVERSE = Object.freeze([
  'SECURITY:US:SPY:ARCX',
  'SECURITY:US:QQQ:XNAS',
  'SECURITY:US:AAPL:XNAS',
  'SECURITY:US:MSFT:XNAS',
  'SECURITY:US:NVDA:XNAS',
  'CRYPTO:GLOBAL:BTC:USD:SIM',
  'CRYPTO:GLOBAL:ETH:USD:SIM',
] as const);

export type HeliosLiveMarketInstrumentId = (typeof HELIOS_LIVE_MARKET_DATA_UNIVERSE)[number];

export function isHeliosLiveMarketInstrument(instrumentId: string): instrumentId is HeliosLiveMarketInstrumentId {
  return (HELIOS_LIVE_MARKET_DATA_UNIVERSE as readonly string[]).includes(instrumentId);
}

export function primaryLiveMarketProvider(instrumentId: string): 'alpaca' | 'kraken' {
  return instrumentId.startsWith('CRYPTO:') ? 'kraken' : 'alpaca';
}