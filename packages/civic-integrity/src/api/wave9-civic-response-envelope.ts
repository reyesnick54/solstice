/**
 * Wave 9 uniform civic API response envelope (P9.1) for verifier-facing routes.
 * Money and Q32.32 values are decimal strings in JSON; times are canonical UTC instants.
 */

import type { UtcInstant } from '@solstice/domain';

export const CIVIC_WAVE9_ENVELOPE_SCHEMA = 'sunrey.civic.wave9_envelope.v1' as const;

export type CivicWave9DataState = 'SKYREY_TEST_COIN_SIMULATION' | 'SKYREY_TEST_COIN_TESTNET';

export type CivicWave9NetworkState = 'simulation' | 'testnet';

export type CivicWave9StateSlice = Readonly<{
  readonly dataState: CivicWave9DataState;
  readonly networkState: CivicWave9NetworkState;
  readonly testCoinLabel: 'NON_PRODUCTION_TEST_COINS';
}>;

export type CivicWave9ErrorBody = Readonly<{
  readonly code: string;
  readonly message: string;
  readonly category: string;
  readonly retryable: boolean;
  readonly metadata: Readonly<Record<string, string>>;
}>;

export type CivicWave9Envelope<T> = Readonly<{
  readonly schema: typeof CIVIC_WAVE9_ENVELOPE_SCHEMA;
  readonly state: CivicWave9StateSlice;
  readonly generatedAtUtc: UtcInstant;
  readonly ok: true;
  readonly result: T;
  readonly error: null;
}>;

export type CivicWave9ErrorEnvelope = Readonly<{
  readonly schema: typeof CIVIC_WAVE9_ENVELOPE_SCHEMA;
  readonly state: CivicWave9StateSlice;
  readonly generatedAtUtc: UtcInstant;
  readonly ok: false;
  readonly result: null;
  readonly error: CivicWave9ErrorBody;
}>;

export const CIVIC_WAVE9_SIMULATION_STATE: CivicWave9StateSlice = Object.freeze({
  dataState: 'SKYREY_TEST_COIN_SIMULATION',
  networkState: 'simulation',
  testCoinLabel: 'NON_PRODUCTION_TEST_COINS',
});

export function civicWave9Success<T>(input: {
  readonly result: T;
  readonly generatedAtUtc: UtcInstant;
  readonly state?: CivicWave9StateSlice;
}): CivicWave9Envelope<T> {
  return Object.freeze({
    schema: CIVIC_WAVE9_ENVELOPE_SCHEMA,
    state: input.state ?? CIVIC_WAVE9_SIMULATION_STATE,
    generatedAtUtc: input.generatedAtUtc,
    ok: true,
    result: input.result,
    error: null,
  });
}

export function civicWave9Failure(input: {
  readonly code: string;
  readonly message: string;
  readonly category: string;
  readonly retryable: boolean;
  readonly generatedAtUtc: UtcInstant;
  readonly metadata?: Readonly<Record<string, string>>;
  readonly state?: CivicWave9StateSlice;
}): CivicWave9ErrorEnvelope {
  return Object.freeze({
    schema: CIVIC_WAVE9_ENVELOPE_SCHEMA,
    state: input.state ?? CIVIC_WAVE9_SIMULATION_STATE,
    generatedAtUtc: input.generatedAtUtc,
    ok: false,
    result: null,
    error: Object.freeze({
      code: input.code,
      message: input.message,
      category: input.category,
      retryable: input.retryable,
      metadata: Object.freeze(input.metadata ?? {}),
    }),
  });
}

/** Serialize bigint fixed-point values for Wave 9 JSON bodies. */
export function decimalStringFromBigint(value: bigint): string {
  return value.toString(10);
}