import { secureRandomBytes } from '@solstice/security';

export type RandomBytesPort = Readonly<{
  readonly randomBytes: (length: number) => Uint8Array;
}>;

export const PRODUCTION_RANDOM_BYTES_PORT: RandomBytesPort = Object.freeze({
  randomBytes: (length: number) => secureRandomBytes(length),
});

/** Branded deterministic randomness for tests only. */
export const TESTIMONY_DETERMINISTIC_RANDOM_BRAND = Symbol.for(
  'solstice.civic.testimony.deterministic_random',
);

export type TestimonyDeterministicRandomBytesPort = RandomBytesPort &
  Readonly<{
    readonly [TESTIMONY_DETERMINISTIC_RANDOM_BRAND]: true;
  }>;

export function markTestimonyDeterministicRandomPort(
  port: RandomBytesPort,
): TestimonyDeterministicRandomBytesPort {
  return Object.freeze({
    ...port,
    [TESTIMONY_DETERMINISTIC_RANDOM_BRAND]: true as const,
  });
}

export function isTestimonyDeterministicRandomPort(
  port: RandomBytesPort,
): port is TestimonyDeterministicRandomBytesPort {
  return (
    typeof port === 'object' &&
    (port as TestimonyDeterministicRandomBytesPort)[TESTIMONY_DETERMINISTIC_RANDOM_BRAND] === true
  );
}