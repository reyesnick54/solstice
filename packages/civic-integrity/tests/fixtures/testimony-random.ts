/**
 * Deterministic random bytes for testimony tests — construct only via this module (P10.1 linter).
 */

export type RandomBytesPort = Readonly<{
  readonly randomBytes: (length: number) => Uint8Array;
}>;

const deterministicBrand = Symbol.for('@solstice/civic-integrity/DeterministicRandomBytesPort');

export type DeterministicRandomBytesPort = RandomBytesPort & {
  readonly [deterministicBrand]: true;
};

export function createDeterministicRandomBytesPort(seed: Uint8Array): DeterministicRandomBytesPort {
  let offset = 0;
  return Object.freeze({
    [deterministicBrand]: true,
    randomBytes(length: number): Uint8Array {
      const out = new Uint8Array(length);
      for (let i = 0; i < length; i += 1) {
        out[i] = seed[(offset + i) % seed.length]!;
      }
      offset = (offset + length) % seed.length;
      return out;
    },
  });
}