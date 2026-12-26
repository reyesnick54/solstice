import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import {
  ALPACA_CREDENTIAL_KEY_ENV,
  ALPACA_CREDENTIAL_SECRET_ENV,
  HELIOS_DATA_MARKET_CAPABILITY,
} from './capability.ts';
import { qualityForProviderFailure } from './classify.ts';
import { HeliosLiveMarketRateLimiter, type HeliosLiveMarketClock } from './rate-limit.ts';
import type { AlpacaBarsPayload, LiveMarketHttpResult } from './types.ts';

const ALPACA_DATA_BASE = 'https://data.alpaca.markets';

export type AlpacaMarketAssetClass = 'us_equity' | 'crypto';

export type AlpacaFetchBarsRequest = {
  readonly assetClass: AlpacaMarketAssetClass;
  readonly symbol: string;
  readonly timeframe: '1Min' | '1Day';
  readonly start: UtcInstant;
  readonly end: UtcInstant;
  readonly pageToken?: string | null;
};

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export class LiveAlpacaMarketDataClient {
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

  private credentials(): { readonly keyId: string; readonly secret: string } | null {
    const keyId = this.env[ALPACA_CREDENTIAL_KEY_ENV]?.trim();
    const secret = this.env[ALPACA_CREDENTIAL_SECRET_ENV]?.trim();
    if (!keyId || !secret) return null;
    return Object.freeze({ keyId, secret });
  }

  private receivedAt(): UtcInstant {
    return asUtcInstant(new Date(this.clock.nowMs()).toISOString());
  }

  async fetchBars(request: AlpacaFetchBarsRequest): Promise<LiveMarketHttpResult<AlpacaBarsPayload>> {
    assertLiveCapabilityActive('helios.data.market', this.env, this.liveCapabilityOptions);
    const receivedAt = this.receivedAt();
    const creds = this.credentials();
    if (!creds) {
      return Object.freeze({
        ok: false,
        code: 'NOT_CONFIGURED',
        httpStatus: null,
        message: 'Alpaca credentials not configured',
        receivedAt,
        quality: qualityForProviderFailure('NOT_CONFIGURED'),
      });
    }

    const limit = this.rateLimiter.acquire('alpaca');
    if (!limit.allowed) {
      return Object.freeze({
        ok: false,
        code: 'RATE_LIMITED',
        httpStatus: 429,
        message: `Alpaca rate limited (${limit.window})`,
        receivedAt,
        quality: qualityForProviderFailure('RATE_LIMITED'),
      });
    }

    const path =
      request.assetClass === 'crypto'
        ? `/v1beta3/crypto/us/bars`
        : `/v2/stocks/${encodeURIComponent(request.symbol)}/bars`;
    const params = new URLSearchParams({
      timeframe: request.timeframe,
      start: request.start,
      end: request.end,
      limit: '10000',
    });
    if (request.assetClass === 'crypto') {
      params.set('symbols', request.symbol);
    }
    if (request.pageToken) {
      params.set('page_token', request.pageToken);
    }
    const url = `${ALPACA_DATA_BASE}${path}?${params.toString()}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchFn(url, {
        method: 'GET',
        headers: {
          'APCA-API-KEY-ID': creds.keyId,
          'APCA-API-SECRET-KEY': creds.secret,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('retry-after') ?? '0');
        if (retryAfter > 0) {
          this.rateLimiter.applyCooldown('alpaca', this.clock.nowMs() + retryAfter * 1000);
        }
        return Object.freeze({
          ok: false,
          code: 'RATE_LIMITED',
          httpStatus: 429,
          message: 'Alpaca HTTP 429',
          receivedAt: this.receivedAt(),
          quality: qualityForProviderFailure('RATE_LIMITED'),
        });
      }
      if (!response.ok) {
        return Object.freeze({
          ok: false,
          code: 'PROVIDER_HTTP_ERROR',
          httpStatus: response.status,
          message: `Alpaca HTTP ${response.status}`,
          receivedAt: this.receivedAt(),
          quality: qualityForProviderFailure('PROVIDER_HTTP_ERROR'),
        });
      }
      const data = (await response.json()) as AlpacaBarsPayload;
      return Object.freeze({ ok: true, data, receivedAt: this.receivedAt() });
    } catch (error) {
      const aborted = controller.signal.aborted;
      return Object.freeze({
        ok: false,
        code: aborted ? 'TIMEOUT' : 'NETWORK',
        httpStatus: null,
        message: aborted ? 'Alpaca request timed out' : error instanceof Error ? error.message : String(error),
        receivedAt: this.receivedAt(),
        quality: qualityForProviderFailure(aborted ? 'TIMEOUT' : 'NETWORK'),
      });
    } finally {
      clearTimeout(timer);
    }
  }
}