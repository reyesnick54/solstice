/**
 * Provider reliability controls for institution adapters.
 */

import { randomUUID } from 'node:crypto';

import { UniversalCircuitBreaker } from '../provider-runtime/universal/control.ts';
import type { AtlasResult } from './types.ts';
import { atlasErr, atlasOk } from './types.ts';

export type AtlasReliabilityOptions = {
  readonly timeoutMs?: number;
  readonly maxRequestsPerMinute?: number;
  readonly circuitBreaker?: UniversalCircuitBreaker;
  readonly nowMs?: () => number;
};

export class AtlasRateLimiter {
  readonly #limit: number;
  readonly #windowMs: number;
  readonly #counts = new Map<string, { count: number; windowStart: number }>();
  readonly #nowMs: () => number;

  constructor(maxRequestsPerMinute: number, nowMs: () => number = () => Date.now()) {
    this.#limit = maxRequestsPerMinute;
    this.#windowMs = 60_000;
    this.#nowMs = nowMs;
  }

  allow(institutionId: string): boolean {
    const now = this.#nowMs();
    const row = this.#counts.get(institutionId) ?? { count: 0, windowStart: now };
    if (now - row.windowStart >= this.#windowMs) {
      this.#counts.set(institutionId, { count: 1, windowStart: now });
      return true;
    }
    if (row.count >= this.#limit) {
      return false;
    }
    this.#counts.set(institutionId, { count: row.count + 1, windowStart: row.windowStart });
    return true;
  }
}

export class AtlasIdempotencyStore {
  readonly #seen = new Map<string, unknown>();

  get<T>(key: string): T | undefined {
    return this.#seen.get(key) as T | undefined;
  }

  put<T>(key: string, value: T): void {
    if (!this.#seen.has(key)) {
      this.#seen.set(key, value);
    }
  }
}

export type AtlasReliabilityContext = {
  readonly institutionId: string;
  readonly correlationId: string;
  readonly idempotencyKey?: string;
  readonly operation: string;
};

export class AtlasReliabilityGuard {
  readonly #timeoutMs: number;
  readonly #circuit: UniversalCircuitBreaker;
  readonly #rateLimiter: AtlasRateLimiter;
  readonly #idempotency: AtlasIdempotencyStore;
  readonly #nowMs: () => number;

  constructor(options: AtlasReliabilityOptions = {}) {
    this.#timeoutMs = options.timeoutMs ?? 5_000;
    this.#circuit = options.circuitBreaker ?? new UniversalCircuitBreaker();
    this.#rateLimiter = new AtlasRateLimiter(options.maxRequestsPerMinute ?? 120, options.nowMs);
    this.#idempotency = new AtlasIdempotencyStore();
    this.#nowMs = options.nowMs ?? (() => Date.now());
  }

  forceCircuitOpen(): void {
    for (let i = 0; i < 5; i += 1) {
      this.#circuit.recordFailure(this.#nowMs());
    }
  }

  correlationId(provided?: string): string {
    return provided && provided.length > 0 ? provided : randomUUID();
  }

  async invoke<T>(
    ctx: AtlasReliabilityContext,
    fn: () => Promise<AtlasResult<T>>,
  ): Promise<AtlasResult<T>> {
    if (!this.#rateLimiter.allow(ctx.institutionId)) {
      return atlasErr('RATE_LIMITED', 'institution rate limit exceeded', ctx.correlationId);
    }
    if (!this.#circuit.allowRequest(this.#nowMs())) {
      return atlasErr('PROVIDER_CIRCUIT_OPEN', 'institution adapter circuit is open', ctx.correlationId);
    }
    if (ctx.idempotencyKey) {
      const key = `${ctx.institutionId}:${ctx.operation}:${ctx.idempotencyKey}`;
      const cached = this.#idempotency.get<AtlasResult<T>>(key);
      if (cached) {
        return Object.freeze({ ...cached, correlationId: ctx.correlationId });
      }
    }
    const timeout = new Promise<AtlasResult<T>>((resolve) => {
      setTimeout(
        () => resolve(atlasErr('PROVIDER_TIMEOUT', 'institution adapter exceeded timeout', ctx.correlationId)),
        this.#timeoutMs,
      );
    });
    let result: AtlasResult<T>;
    try {
      result = await Promise.race([fn(), timeout]);
    } catch {
      this.#circuit.recordFailure(this.#nowMs());
      return atlasErr('PROVIDER_UNAVAILABLE', 'institution adapter failed', ctx.correlationId);
    }
    if (result.ok) {
      this.#circuit.recordSuccess();
    } else if (result.error.code === 'PROVIDER_UNAVAILABLE' || result.error.code === 'PROVIDER_TIMEOUT') {
      this.#circuit.recordFailure(this.#nowMs());
    }
    if (ctx.idempotencyKey && result.ok) {
      const key = `${ctx.institutionId}:${ctx.operation}:${ctx.idempotencyKey}`;
      this.#idempotency.put(key, result);
    }
    return result.ok ? atlasOk(result.value, ctx.correlationId) : atlasErr(result.error.code, result.error.message, ctx.correlationId);
  }
}