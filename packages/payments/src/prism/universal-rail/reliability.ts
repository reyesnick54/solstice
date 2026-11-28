import type { UtcInstant } from '../../../../domain/src/time.ts';
import { RailCircuitBreaker, type CircuitFailureKind } from '../../rail-health.ts';

export type RateLimitState = {
  readonly tokens: number;
  readonly maxPerMinute: number;
};

const DEFAULT_MAX_PER_MINUTE = 120;

export class FinancialRailReliabilityGuard {
  private readonly breaker: RailCircuitBreaker;
  private readonly rateLimits = new Map<string, { count: number; windowStartMs: number }>();
  private readonly now: () => UtcInstant;

  constructor(now: () => UtcInstant) {
    this.now = now;
    this.breaker = new RailCircuitBreaker(now);
  }

  circuitSnapshot(providerId: string) {
    return this.breaker.snapshot(providerId as never);
  }

  recordSuccess(providerId: string) {
    return this.breaker.recordSuccess(providerId as never);
  }

  recordFailure(providerId: string, kind: CircuitFailureKind) {
    return this.breaker.recordFailure(providerId as never, kind);
  }

  checkRateLimit(providerId: string, maxPerMinute = DEFAULT_MAX_PER_MINUTE): RateLimitState {
    const key = providerId;
    const ts = Date.parse(this.now());
    const row = this.rateLimits.get(key) ?? { count: 0, windowStartMs: ts };
    const elapsed = ts - row.windowStartMs;
    const count = elapsed >= 60_000 ? 1 : row.count + 1;
    const windowStartMs = elapsed >= 60_000 ? ts : row.windowStartMs;
    this.rateLimits.set(key, { count, windowStartMs });
    return Object.freeze({
      tokens: Math.max(0, maxPerMinute - count),
      maxPerMinute,
    });
  }

  /**
   * Financial mutations are not blindly retried. Query-first when uncertain.
   */
  shouldRetryMutation(input: {
    readonly status: 'TIMEOUT' | 'TRANSIENT' | 'UNKNOWN';
    readonly submissionKnown: boolean;
  }): boolean {
    if (!input.submissionKnown) {
      return false;
    }
    if (input.status === 'UNKNOWN') {
      return false;
    }
    return input.status === 'TRANSIENT';
  }
}