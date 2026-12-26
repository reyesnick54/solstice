import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { HELIOS_DATA_MARKET_CAPABILITY } from './capability.ts';
import { qualityForProviderFailure } from './classify.ts';
import { HeliosLiveMarketRateLimiter, type HeliosLiveMarketClock } from './rate-limit.ts';
import type { KrakenOhlcPayload, LiveMarketHttpResult } from './types.ts';

const KRAKEN_PUBLIC_BASE = 'https://api.kraken.com/0/public';

export type KrakenOhlcInterval = 1 | 5 | 15 | 60 | 240 | 1440;

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export class LiveKrakenPublicMarketDataClient {
  private readonly env: LiveCapabilityEnv;
  private readonly liveCapabilityOptions?: ResolveLiveCapabilitiesOptions;
  private readonly fetchFn: FetchLike;
  private readonly rateLimiter: HeliosLiveMarketRateLimiter;
  private readonly timeoutMs: number;
  private readonly clock: HeliosLiveMarketClock;

  constructor(input: {
    readonly env?: LiveCapabilityEnv;
    readonly fetchFn?: FetchLike;
    readonly clock: HeliosLiveMarketClock;
    readonly rateLimiter?: HeliosLiveMarketRateLimiter;
    readonly timeoutMs?: number;
    readonly activationStore?: CapabilityActivationStore;
  }) {
    this.env = input.env ?? process.env;
    this.liveCapabilityOptions = input.activationStore ? { activationStore: input.activationStore } : undefined;
    assertLiveCapabilityActive('helios.data.market', this.env, this.liveCapabilityOptions);
    this.fetchFn = input.fetchFn ?? fetch;
    this.clock = input.clock;
    this.rateLimiter = input.rateLimiter ?? new HeliosLiveMarketRateLimiter(input.clock);
    this.timeoutMs = input.timeoutMs ?? 10_000;
  }

  private receivedAt(): UtcInstant {
    return asUtcInstant(new Date(this.clock.nowMs()).toISOString());
  }

  async fetchOhlc(input: {
    readonly pair: string;
    readonly interval: KrakenOhlcInterval;
    readonly since?: number;
  }): Promise<LiveMarketHttpResult<KrakenOhlcPayload>> {
    assertLiveCapabilityActive('helios.data.market', this.env, this.liveCapabilityOptions);
    const limit = this.rateLimiter.acquire('kraken');
    if (!limit.allowed) {
      return Object.freeze({
        ok: false,
        code: 'RATE_LIMITED',
        httpStatus: 429,
        message: `Kraken rate limited (${limit.window})`,
        receivedAt: this.receivedAt(),
        quality: qualityForProviderFailure('RATE_LIMITED'),
      });
    }

    const params = new URLSearchParams({
      pair: input.pair,
      interval: String(input.interval),
    });
    if (input.since !== undefined) {
      params.set('since', String(input.since));
    }
    const url = `${KRAKEN_PUBLIC_BASE}/OHLC?${params.toString()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(url, { method: 'GET', signal: controller.signal });
      if (response.status === 429) {
        return Object.freeze({
          ok: false,
          code: 'RATE_LIMITED',
          httpStatus: 429,
          message: 'Kraken HTTP 429',
          receivedAt: this.receivedAt(),
          quality: qualityForProviderFailure('RATE_LIMITED'),
        });
      }
      if (!response.ok) {
        return Object.freeze({
          ok: false,
          code: 'PROVIDER_HTTP_ERROR',
          httpStatus: response.status,
          message: `Kraken HTTP ${response.status}`,
          receivedAt: this.receivedAt(),
          quality: qualityForProviderFailure('PROVIDER_HTTP_ERROR'),
        });
      }
      const data = (await response.json()) as KrakenOhlcPayload;
      if (data.error?.length) {
        return Object.freeze({
          ok: false,
          code: 'PROVIDER_ERROR',
          httpStatus: 200,
          message: data.error.join(', '),
          receivedAt: this.receivedAt(),
          quality: qualityForProviderFailure('PROVIDER_ERROR'),
        });
      }
      return Object.freeze({ ok: true, data, receivedAt: this.receivedAt() });
    } catch (error) {
      const aborted = controller.signal.aborted;
      return Object.freeze({
        ok: false,
        code: aborted ? 'TIMEOUT' : 'NETWORK',
        httpStatus: null,
        message: aborted ? 'Kraken request timed out' : error instanceof Error ? error.message : String(error),
        receivedAt: this.receivedAt(),
        quality: qualityForProviderFailure(aborted ? 'TIMEOUT' : 'NETWORK'),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchTicker(pair: string): Promise<LiveMarketHttpResult<unknown>> {
    assertLiveCapabilityActive('helios.data.market', this.env, this.liveCapabilityOptions);
    const limit = this.rateLimiter.acquire('kraken');
    if (!limit.allowed) {
      return Object.freeze({
        ok: false,
        code: 'RATE_LIMITED',
        httpStatus: 429,
        message: `Kraken rate limited (${limit.window})`,
        receivedAt: this.receivedAt(),
        quality: qualityForProviderFailure('RATE_LIMITED'),
      });
    }
    const url = `${KRAKEN_PUBLIC_BASE}/Ticker?pair=${encodeURIComponent(pair)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(url, { method: 'GET', signal: controller.signal });
      if (!response.ok) {
        return Object.freeze({
          ok: false,
          code: 'PROVIDER_HTTP_ERROR',
          httpStatus: response.status,
          message: `Kraken HTTP ${response.status}`,
          receivedAt: this.receivedAt(),
          quality: qualityForProviderFailure('PROVIDER_HTTP_ERROR'),
        });
      }
      return Object.freeze({ ok: true, data: await response.json(), receivedAt: this.receivedAt() });
    } catch (error) {
      const aborted = controller.signal.aborted;
      return Object.freeze({
        ok: false,
        code: aborted ? 'TIMEOUT' : 'NETWORK',
        httpStatus: null,
        message: aborted ? 'Kraken ticker timed out' : error instanceof Error ? error.message : String(error),
        receivedAt: this.receivedAt(),
        quality: qualityForProviderFailure(aborted ? 'TIMEOUT' : 'NETWORK'),
      });
    } finally {
      clearTimeout(timer);
    }
  }
}