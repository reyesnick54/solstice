/**
 * Canonical HELIOS instrument IDs for MD06 multi-asset universe entries.
 *
 * Ticker alone is never canonical identity.
 */

export function buildHeliosUniverseEquityInstrumentId(input: {
  readonly symbol: string;
  readonly venueMic: string;
}): string {
  return `SECURITY:US:${input.symbol.toUpperCase()}:${input.venueMic.toUpperCase()}`;
}

export function buildHeliosUniverseCryptoInstrumentId(input: {
  readonly baseAsset: string;
  readonly quoteAsset?: string;
}): string {
  const base = input.baseAsset.toUpperCase();
  const quote = (input.quoteAsset ?? 'USD').toUpperCase();
  return `CRYPTO:GLOBAL:${base}:${quote}:KRAKEN`;
}