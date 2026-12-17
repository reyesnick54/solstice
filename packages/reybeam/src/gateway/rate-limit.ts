import { refuse, type ReyBeamGatewayRefusal } from './refusal.ts';

export type ReyBeamGatewayRateLimitDecision = {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterMs: number;
};

export type ReyBeamGatewayRateLimiter = {
  consume(input: {
    readonly identityId: string;
    readonly nowMs: number;
    readonly limitPerMinute: number;
  }): ReyBeamGatewayRateLimitDecision;
};

type Bucket = {
  windowStartMs: number;
  count: number;
};

export class MemoryReyBeamGatewayRateLimiter implements ReyBeamGatewayRateLimiter {
  readonly #buckets = new Map<string, Bucket>();

  consume(input: {
    readonly identityId: string;
    readonly nowMs: number;
    readonly limitPerMinute: number;
  }): ReyBeamGatewayRateLimitDecision {
    const windowMs = 60_000;
    const windowStart = input.nowMs - (input.nowMs % windowMs);
    const existing = this.#buckets.get(input.identityId);
    const bucket =
      existing && existing.windowStartMs === windowStart
        ? existing
        : { windowStartMs: windowStart, count: 0 };
    if (bucket.count >= input.limitPerMinute) {
      const retryAfterMs = windowStart + windowMs - input.nowMs;
      return { allowed: false, remaining: 0, retryAfterMs: retryAfterMs > 0 ? retryAfterMs : 1 };
    }
    bucket.count += 1;
    this.#buckets.set(input.identityId, bucket);
    return {
      allowed: true,
      remaining: input.limitPerMinute > bucket.count ? input.limitPerMinute - bucket.count : 0,
      retryAfterMs: 0,
    };
  }
}

export function rateLimitRefusal(decision: ReyBeamGatewayRateLimitDecision): ReyBeamGatewayRefusal {
  return refuse('RATE_LIMITED', 'per-identity rate limit exceeded', decision.retryAfterMs);
}