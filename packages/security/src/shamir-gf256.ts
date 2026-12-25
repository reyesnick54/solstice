/**
 * Shamir secret sharing (Shamir 1979) over GF(2^8) with reduction polynomial
 * x^8 + x^4 + x^3 + x + 1 (0x11B), as in SLIP-0039 and HashiCorp Vault.
 * Core GF(256) split/join: simbo1905/shamir 0.7.1 (Apache-2.0, Codahale GF256.js).
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { split: shamirSplit, join: shamirJoin } = require('shamir/src/main/js/Scheme.js') as {
  split: (
    randomBytes: (length: number) => Uint8Array,
    n: number,
    k: number,
    secret: Uint8Array,
  ) => Record<string, Uint8Array>;
  join: (parts: Record<string, Uint8Array>) => Uint8Array;
};

export type ShamirShareGf256 = Readonly<{
  readonly x: number;
  readonly y: Uint8Array;
}>;

function randomBytesFromPort(randomByte: () => number, length: number): Uint8Array {
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i += 1) {
    out[i] = randomByte() & 0xff;
  }
  return out;
}

/** Split `secret` into `shareCount` shares requiring `threshold` to reconstruct. */
export function shamirSplitGf256(input: {
  readonly secret: Uint8Array;
  readonly threshold: number;
  readonly shareCount: number;
  readonly randomByte: () => number;
}): readonly ShamirShareGf256[] {
  const { secret, threshold, shareCount, randomByte } = input;
  const parts = shamirSplit(
    (len) => randomBytesFromPort(randomByte, len),
    shareCount,
    threshold,
    secret,
  );
  return Object.freeze(
    Object.keys(parts)
      .map((key) =>
        Object.freeze({
          x: Number(key),
          y: Uint8Array.from(parts[key]!),
        }),
      )
      .sort((a, b) => a.x - b.x),
  );
}

/** Reconstruct secret bytes from any `threshold` or more distinct shares. */
export function shamirCombineGf256(shares: readonly ShamirShareGf256[]): Uint8Array {
  const parts: Record<string, Uint8Array> = {};
  for (const share of shares) {
    parts[String(share.x)] = Uint8Array.from(share.y);
  }
  return shamirJoin(parts);
}