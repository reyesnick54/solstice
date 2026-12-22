import { createHash } from 'node:crypto';

import type { BootstrapIntervalPpm, PerMilleRate } from './types.ts';

export const DEFAULT_BOOTSTRAP_ITERATIONS = 500;

function parseSeed(seed: string): bigint {
  const trimmed = seed.trim();
  if (trimmed.length === 0) {
    throw new TypeError('bootstrap seed must be non-empty');
  }
  if (/^[0-9]+$/.test(trimmed)) {
    return BigInt(trimmed);
  }
  const hex = createHash('sha256').update(trimmed, 'utf8').digest('hex');
  return BigInt(`0x${hex.slice(0, 16)}`);
}

export function createSeededRng(seed: string): () => bigint {
  let state = parseSeed(seed) & ((1n << 64n) - 1n);
  return () => {
    state = (state * 6_364_136_223_846_793_005n + 1n) & ((1n << 64n) - 1n);
    return state;
  };
}

export function rateToPpm(numerator: bigint, denominator: bigint): PerMilleRate {
  if (denominator === 0n) {
    return 0;
  }
  const scaled = (numerator * 1000n) / denominator;
  if (scaled > 1000n) {
    return 1000;
  }
  if (scaled < 0n) {
    return 0;
  }
  return Number(scaled);
}

function percentileSorted(sorted: readonly number[], quantilePpm: number): PerMilleRate {
  if (sorted.length === 0) {
    return 0;
  }
  const index = Math.floor(((sorted.length - 1) * quantilePpm) / 1000);
  return sorted[Math.max(0, Math.min(sorted.length - 1, index))]!;
}

export function bootstrapRatePpm(input: {
  readonly outcomes: readonly boolean[];
  readonly seed: string;
  readonly iterations?: number;
}): BootstrapIntervalPpm {
  const iterations = input.iterations ?? DEFAULT_BOOTSTRAP_ITERATIONS;
  const rng = createSeededRng(input.seed);
  const n = input.outcomes.length;
  if (n === 0) {
    return Object.freeze({
      lowerPpm: 0,
      pointPpm: 0,
      upperPpm: 0,
      bootstrapSeed: input.seed,
      bootstrapIterations: iterations,
    });
  }
  const pointNumerator = input.outcomes.filter(Boolean).length;
  const pointPpm = rateToPpm(BigInt(pointNumerator), BigInt(n));
  const samples: number[] = [];
  for (let i = 0; i < iterations; i += 1) {
    let hits = 0;
    for (let j = 0; j < n; j += 1) {
      const index = Number(rng() % BigInt(n));
      if (input.outcomes[index]) {
        hits += 1;
      }
    }
    samples.push(rateToPpm(BigInt(hits), BigInt(n)));
  }
  samples.sort((left, right) => left - right);
  return Object.freeze({
    lowerPpm: percentileSorted(samples, 25),
    pointPpm,
    upperPpm: percentileSorted(samples, 975),
    bootstrapSeed: input.seed,
    bootstrapIterations: iterations,
  });
}