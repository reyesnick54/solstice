import { performance } from 'node:perf_hooks';

import type { PrismExecutableQuotesRuntime } from './runtime.ts';
import type { ExecutableEconomicQuote } from './types.ts';
import type { ReserveLiquidityInput } from './reservation-service.ts';

export type ContentionBenchmarkResult = {
  readonly attempts: number;
  readonly successes: number;
  readonly contentions: number;
  readonly quoteComputeMsP50: number;
  readonly reservationAcquireMsP50: number;
};

export async function benchmarkReservationContention(input: {
  readonly runtime: PrismExecutableQuotesRuntime;
  readonly quote: ExecutableEconomicQuote;
  readonly attempts: number;
  readonly reserveInput: Omit<ReserveLiquidityInput, 'quote' | 'now'>;
  readonly quoteCompute: () => void;
}): Promise<ContentionBenchmarkResult> {
  const quoteSamples: number[] = [];
  const reservationSamples: number[] = [];
  let successes = 0;
  let contentions = 0;

  for (let i = 0; i < input.attempts; i++) {
    const q0 = performance.now();
    input.quoteCompute();
    quoteSamples.push(performance.now() - q0);

    const r0 = performance.now();
    const outcome = await input.runtime.reservations.requestReservation({
      ...input.reserveInput,
      quote: input.quote,
      now: input.runtime.now(),
      idempotencyKey: `${input.reserveInput.idempotencyKey}:${i}`,
    });
    reservationSamples.push(performance.now() - r0);
    if (outcome.ok) {
      successes += 1;
    } else if (outcome.reasons.includes('RESERVATION_CONTENTION') || outcome.reasons.includes('insufficient_pool_liquidity')) {
      contentions += 1;
    }
  }

  return Object.freeze({
    attempts: input.attempts,
    successes,
    contentions,
    quoteComputeMsP50: percentile(quoteSamples, 50),
    reservationAcquireMsP50: percentile(reservationSamples, 50),
  });
}

function percentile(samples: number[], pct: number): number {
  if (samples.length === 0) {
    return 0;
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((pct / 100) * sorted.length));
  return sorted[idx] ?? 0;
}