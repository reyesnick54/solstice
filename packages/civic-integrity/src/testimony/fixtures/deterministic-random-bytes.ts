import type { RandomBytesPort } from '../random-bytes.ts';

/** Brand: deterministic ports are test/fixture-only (enforced by architectural linter). */
export const DETERMINISTIC_RANDOM_BYTES_PORT_BRAND = Symbol.for(
  'solstice.civic.testimony.DeterministicRandomBytesPort',
);

export type DeterministicRandomBytesPort = RandomBytesPort &
  Readonly<{ readonly [DETERMINISTIC_RANDOM_BYTES_PORT_BRAND]: true }>;

/** Deterministic bytes for tests and simulation fixtures only. */
export function createDeterministicRandomBytesPort(seed: Uint8Array): DeterministicRandomBytesPort {
  let offset = 0;
  return Object.freeze({
    [DETERMINISTIC_RANDOM_BYTES_PORT_BRAND]: true as const,
    randomBytes(byteLength: number): Uint8Array {
      const out = new Uint8Array(byteLength);
      for (let i = 0; i < byteLength; i += 1) {
        out[i] = seed[offset % seed.length]!;
        offset += 1;
      }
      return out;
    },
  });
}