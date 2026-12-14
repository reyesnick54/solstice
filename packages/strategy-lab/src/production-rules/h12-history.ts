import type { UtcInstant } from '@solstice/domain';

import { H12_HISTORICAL_EVIDENCE_SCHEMA } from './taxonomy.ts';
import type { DailyBar } from './types.ts';

export const H12_HISTORICAL_FIXTURE_START = '2020-01-02T21:00:00.000Z' as UtcInstant;

/** Deterministic synthetic daily history for production-rule backtests (not forward evidence). */
export function synthesizeH12DailyHistory(input: {
  readonly instrumentId: string;
  readonly barCount: number;
  readonly seed: number;
  readonly startAt?: UtcInstant;
}): readonly DailyBar[] {
  const startMs = Date.parse(input.startAt ?? H12_HISTORICAL_FIXTURE_START);
  const dayMs = 86_400_000;
  const bars: DailyBar[] = [];
  let price = 10_000n + BigInt((input.seed % 97) * 100);
  for (let i = 0; i < input.barCount; i++) {
    const wave = BigInt(Math.round(Math.sin((i + input.seed) * 0.15) * 200));
    const drift = BigInt(i * (input.seed % 7));
    const close = price + wave + drift;
    const high = close + 50n;
    const low = close - 40n;
    bars.push(
      Object.freeze({
        instrumentId: input.instrumentId,
        asOf: new Date(startMs + i * dayMs).toISOString() as UtcInstant,
        closeMinor: close,
        highMinor: high,
        lowMinor: low,
        volumeUnits: 1_000_000n + BigInt(i * 1000),
      }),
    );
    price = close;
  }
  return Object.freeze(bars);
}

export function h12HistoryManifest(instrumentIds: readonly string[], barCount: number): {
  readonly schema: typeof H12_HISTORICAL_EVIDENCE_SCHEMA;
  readonly evidenceClass: 'HISTORICAL';
  readonly instrumentIds: readonly string[];
  readonly barCount: number;
} {
  return Object.freeze({
    schema: H12_HISTORICAL_EVIDENCE_SCHEMA,
    evidenceClass: 'HISTORICAL',
    instrumentIds: Object.freeze([...instrumentIds]),
    barCount,
  });
}