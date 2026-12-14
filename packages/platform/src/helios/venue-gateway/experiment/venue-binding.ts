import type { HeliosVenueOrderGateway } from '../types.ts';
import { alpacaInstrument } from '../alpaca/instruments.ts';
import { krakenInstrument } from '../kraken/instruments.ts';

export type HeliosVenueDeskBinding = {
  readonly gateway: HeliosVenueOrderGateway;
  readonly lotDecimals: (instrumentId: string) => number;
  readonly orderMinUnits: (instrumentId: string) => bigint | null;
  readonly benchmarkInstrumentId: string;
  readonly cashBalanceAssets: readonly string[];
};

export function krakenVenueDeskBinding(gateway: HeliosVenueOrderGateway): HeliosVenueDeskBinding {
  return Object.freeze({
    gateway,
    lotDecimals: (id) => krakenInstrument(id)?.lotDecimals ?? 8,
    orderMinUnits: (id) => krakenInstrument(id)?.orderMinUnits ?? null,
    benchmarkInstrumentId: 'BTC_USD',
    cashBalanceAssets: Object.freeze(['ZUSD', 'USD']),
  });
}

export function alpacaVenueDeskBinding(gateway: HeliosVenueOrderGateway): HeliosVenueDeskBinding {
  return Object.freeze({
    gateway,
    lotDecimals: (id) => alpacaInstrument(id)?.lotDecimals ?? 4,
    orderMinUnits: (id) => alpacaInstrument(id)?.orderMinUnits ?? null,
    benchmarkInstrumentId: 'SPY_USD',
    cashBalanceAssets: Object.freeze(['USD']),
  });
}

export function heliosVenueDeskBinding(gateway: HeliosVenueOrderGateway): HeliosVenueDeskBinding {
  if (gateway.venueId.startsWith('alpaca')) return alpacaVenueDeskBinding(gateway);
  return krakenVenueDeskBinding(gateway);
}