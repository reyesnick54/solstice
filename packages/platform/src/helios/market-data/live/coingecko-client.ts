import {
  assertLiveCapabilityActive,
  type CapabilityActivationStore,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { createCoingeckoReferenceAdapter, type CoingeckoFetchFn } from '../../adaptive-alpha-fabric/aaf09-external-crypto/adapters/coingecko-reference.ts';
import { HELIOS_DATA_MARKET_CAPABILITY } from './capability.ts';
import { qualityForProviderFailure } from './classify.ts';
import { HeliosLiveMarketRateLimiter, type HeliosLiveMarketClock } from './rate-limit.ts';
import type { LiveMarketHttpResult } from './types.ts';

/** Maps M06 canonical crypto IDs to AAF09 instrument IDs for the CoinGecko adapter. */
export const M06_TO_AAF09_INSTRUMENT: Readonly<Record<string, string>> = Object.freeze({
  'CRYPTO:GLOBAL:BTC:USD:SIM': 'CRYPTO:AAF09:BTC:USD',
  'CRYPTO:GLOBAL:ETH:USD:SIM': 'CRYPTO:AAF09:ETH:USD',
});

export class LiveCoingeckoMarketDataClient {
  private readonly env: LiveCapabilityEnv;
  private readonly liveCapabilityOptions?: ResolveLiveCapabilitiesOptions;
  private readonly rateLimiter: HeliosLiveMarketRateLimiter;
  private readonly clock: HeliosLiveMarketClock;
  private readonly adapter: ReturnType<typeof createCoingeckoReferenceAdapter>;

  constructor(input: {
    readonly env?: LiveCapabilityEnv;
    readonly fetchFn?: CoingeckoFetchFn;
    readonly clock: HeliosLiveMarketClock;
    readonly rateLimiter?: HeliosLiveMarketRateLimiter;
    readonly activationStore?: CapabilityActivationStore;
  }) {
    this.env = input.env ?? process.env;
    this.liveCapabilityOptions = input.activationStore ? { activationStore: input.activationStore } : undefined;
    assertLiveCapabilityActive('helios.data.market', this.env, this.liveCapabilityOptions);
    this.clock = input.clock;
    this.rateLimiter = input.rateLimiter ?? new HeliosLiveMarketRateLimiter(input.clock);
    const env = this.env;
    const liveCapabilityOptions = this.liveCapabilityOptions;
    const rateLimiter = this.rateLimiter;
    const clock = this.clock;
    const gatedFetch: CoingeckoFetchFn = async (url: string) => {
      assertLiveCapabilityActive('helios.data.market', env, liveCapabilityOptions);
      const limit = rateLimiter.acquire('coingecko');
      if (!limit.allowed) {
        return new Response(JSON.stringify({ error: 'rate_limited' }), { status: 429 });
      }
      return (input.fetchFn ?? fetch)(url);
    };
    this.adapter = createCoingeckoReferenceAdapter({ fetchFn: gatedFetch });
  }

  private receivedAt(): UtcInstant {
    return asUtcInstant(new Date(this.clock.nowMs()).toISOString());
  }

  async fetchReferenceQuote(canonicalInstrumentId: string): Promise<LiveMarketHttpResult<unknown>> {
    assertLiveCapabilityActive('helios.data.market', this.env, this.liveCapabilityOptions);
    const aaf09Id = M06_TO_AAF09_INSTRUMENT[canonicalInstrumentId];
    if (!aaf09Id) {
      return Object.freeze({
        ok: false,
        code: 'MALFORMED_PAYLOAD',
        httpStatus: null,
        message: `no CoinGecko mapping for ${canonicalInstrumentId}`,
        receivedAt: this.receivedAt(),
        quality: qualityForProviderFailure('MALFORMED_PAYLOAD'),
      });
    }
    const nowUtc = this.receivedAt();
    const result = await this.adapter.fetchReferenceQuote({
      instrumentId: aaf09Id,
      nowUtc,
    });
    if (!result.ok) {
      const code =
        result.code === 'PROVIDER_HTTP_ERROR' && result.message.includes('429')
          ? 'RATE_LIMITED'
          : result.code === 'PROVIDER_HTTP_ERROR'
            ? 'PROVIDER_HTTP_ERROR'
            : 'PROVIDER_ERROR';
      return Object.freeze({
        ok: false,
        code: code as 'RATE_LIMITED' | 'PROVIDER_HTTP_ERROR' | 'PROVIDER_ERROR',
        httpStatus: null,
        message: result.message,
        receivedAt: this.receivedAt(),
        quality: qualityForProviderFailure(code as 'RATE_LIMITED'),
      });
    }
    return Object.freeze({ ok: true, data: result.observations, receivedAt: this.receivedAt() });
  }
}