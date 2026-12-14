import type { LiveMarketFetchFailureCode, LiveMarketDataQualityMark } from './types.ts';

export type { LiveMarketDataQualityMark } from './types.ts';

export function qualityForProviderFailure(code: LiveMarketFetchFailureCode): LiveMarketDataQualityMark {
  if (code === 'NOT_CONFIGURED') {
    return Object.freeze({
      qualityState: 'UNAVAILABLE',
      staleState: 'UNKNOWN',
      providerDegraded: true,
    });
  }
  if (code === 'RATE_LIMITED') {
    return Object.freeze({
      qualityState: 'DEGRADED_STALE',
      staleState: 'STALE',
      providerDegraded: true,
    });
  }
  if (code === 'PROVIDER_HTTP_ERROR' || code === 'PROVIDER_ERROR' || code === 'TIMEOUT' || code === 'NETWORK') {
    return Object.freeze({
      qualityState: 'UNAVAILABLE',
      staleState: 'STALE',
      providerDegraded: true,
    });
  }
  return Object.freeze({
    qualityState: 'DEGRADED_MALFORMED',
    staleState: 'STALE',
    providerDegraded: true,
  });
}

export function qualityForFreshObservation(): LiveMarketDataQualityMark {
  return Object.freeze({
    qualityState: 'VALID',
    staleState: 'FRESH',
    providerDegraded: false,
  });
}