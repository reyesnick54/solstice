import { ProviderRateLimiter, type RateLimitResult, type ReliabilityClock } from '@solstice/provider-sdk';
import type { ProviderRateLimitPolicy } from '@solstice/provider-sdk';
import type { HeliosLiveMarketProviderId } from './types.ts';

export type HeliosLiveMarketClock = ReliabilityClock;

const DEFAULT_POLICIES: Readonly<Record<HeliosLiveMarketProviderId, ProviderRateLimitPolicy>> = Object.freeze({
  alpaca: Object.freeze({ requestsPerSecond: 3, requestsPerMinute: 120 }),
  kraken: Object.freeze({ requestsPerSecond: 1, requestsPerMinute: 60 }),
  coingecko: Object.freeze({ requestsPerMinute: 30 }),
});

export class HeliosLiveMarketRateLimiter {
  private readonly limiters: Map<HeliosLiveMarketProviderId, ProviderRateLimiter>;

  constructor(clock: HeliosLiveMarketClock, policies: Partial<Record<HeliosLiveMarketProviderId, ProviderRateLimitPolicy>> = {}) {
    this.limiters = new Map();
    for (const providerId of ['alpaca', 'kraken', 'coingecko'] as const) {
      const policy = policies[providerId] ?? DEFAULT_POLICIES[providerId];
      this.limiters.set(
        providerId,
        new ProviderRateLimiter(policy, clock),
      );
    }
  }

  acquire(providerId: HeliosLiveMarketProviderId): RateLimitResult {
    return this.limiters.get(providerId)!.acquire(providerId);
  }

  applyCooldown(providerId: HeliosLiveMarketProviderId, untilMs: number): void {
    this.limiters.get(providerId)!.applyCooldown(providerId, untilMs);
  }
}