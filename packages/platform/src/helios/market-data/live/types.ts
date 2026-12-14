import type { UtcInstant } from '@solstice/domain';
import type { QualityState } from '../../observation/types.ts';
import type { StaleState } from '../../market-observation/types.ts';

export const HELIOS_LIVE_MARKET_PROVIDERS = ['alpaca', 'kraken', 'coingecko'] as const;
export type HeliosLiveMarketProviderId = (typeof HELIOS_LIVE_MARKET_PROVIDERS)[number];

export type LiveMarketFetchFailureCode =
  | 'RATE_LIMITED'
  | 'PROVIDER_HTTP_ERROR'
  | 'PROVIDER_ERROR'
  | 'MALFORMED_PAYLOAD'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'NOT_CONFIGURED';

export type LiveMarketDataQualityMark = {
  readonly qualityState: QualityState;
  readonly staleState: StaleState;
  readonly providerDegraded: boolean;
};

export type LiveMarketHttpResult<T> =
  | { readonly ok: true; readonly data: T; readonly receivedAt: UtcInstant }
  | {
      readonly ok: false;
      readonly code: LiveMarketFetchFailureCode;
      readonly httpStatus: number | null;
      readonly message: string;
      readonly receivedAt: UtcInstant;
      readonly quality: LiveMarketDataQualityMark;
    };

export type AlpacaStockBar = {
  readonly t: string;
  readonly o: number;
  readonly h: number;
  readonly l: number;
  readonly c: number;
  readonly v: number;
  readonly n?: number;
  readonly vw?: number;
};

export type AlpacaBarsPayload = {
  readonly bars?: readonly AlpacaStockBar[];
  readonly symbol?: string;
  readonly next_page_token?: string | null;
};

export type KrakenOhlcRow = readonly [number, string, string, string, string, string, string, number];

export type KrakenOhlcPayload = {
  readonly error: readonly string[];
  readonly result: Record<string, KrakenOhlcRow[] | number>;
};