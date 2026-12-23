/**
 * Q32.32 fixed-point helpers for PoBV (Wave 6). All bridging and gate paths use these only.
 */

import { createHash } from 'node:crypto';

import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

/** Q32.32 unit: 2^32. */
export const ONE = 1n << 32n;

/** floor(n·ONE / d) for non-negative integers. */
export function q(n: bigint, d: bigint): bigint {
  if (d <= 0n) {
    throw new RangeError('q divisor must be positive');
  }
  return (n * ONE) / d;
}

/** floor(a·b / ONE). */
export function qmul(a: bigint, b: bigint): bigint {
  return (a * b) / ONE;
}

/**
 * floor(a·ONE / b), rounding toward negative infinity for negative `a`.
 * Throws when b = 0.
 */
export function qdiv(a: bigint, b: bigint): bigint {
  if (b === 0n) {
    throw new RangeError('qdiv divisor must be non-zero');
  }
  if (a >= 0n) {
    return (a * ONE) / b;
  }
  return -(((-a) * ONE + b - 1n) / b);
}

/** Integer square root (floor). */
export function isqrt(n: bigint): bigint {
  if (n < 0n) {
    throw new RangeError('isqrt requires non-negative input');
  }
  if (n < 2n) {
    return n;
  }
  let x0 = n;
  let x1 = (x0 + n / x0) >> 1n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + n / x0) >> 1n;
  }
  return x0;
}

/** floor(sqrt(a·ONE)) in Q32.32 scale. */
export function qsqrt(a: bigint): bigint {
  if (a < 0n) {
    throw new RangeError('qsqrt requires non-negative input');
  }
  return isqrt(a * ONE);
}

export function compareCodeUnit(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

/** Rating minor units (ppm of unity) to Q32.32. */
export function ratingMinorToQ32(ratingMinorUnits: bigint): bigint {
  if (ratingMinorUnits < 0n) {
    throw new RangeError('ratingMinorUnits must be non-negative');
  }
  return q(ratingMinorUnits, 1_000_000n);
}

function lengthPrefixedPart(tag: string, seed: Uint8Array, counter: bigint): Buffer {
  return Buffer.concat([encodeString(tag), encodeBytesWithLen(seed), encodeU64(counter)]);
}

function encodeBytesWithLen(value: Uint8Array): Buffer {
  const buf = Buffer.from(value);
  return Buffer.concat([encodeU64(BigInt(buf.length)), buf]);
}

/**
 * Deterministic RNG: SHA-256(tag ‖ seed ‖ counter) with length-prefixed parts; counter from 0.
 */
export class DetRng {
  readonly #tag: string;
  readonly #seed: Uint8Array;
  #counter = 0n;

  constructor(tag: string, seed: Uint8Array) {
    this.#tag = tag;
    this.#seed = seed;
  }

  nextU64(): bigint {
    const digest = createHash('sha256').update(lengthPrefixedPart(this.#tag, this.#seed, this.#counter)).digest();
    this.#counter += 1n;
    return Buffer.from(digest.subarray(0, 8)).readBigUInt64BE(0);
  }

  /** Uniform in [0, n) via rejection sampling (no modulo bias). */
  below(n: bigint): bigint {
    if (n <= 0n) {
      throw new RangeError('below requires positive n');
    }
    const limit = (1n << 64n) / n;
    const threshold = limit * n;
    for (;;) {
      const sample = this.nextU64();
      if (sample < threshold) {
        return sample / limit;
      }
    }
  }

  /** Uniform Q perturbation in [-scale, scale] on the Q32.32 lattice. */
  smallQ(scale: bigint): bigint {
    if (scale < 0n) {
      throw new RangeError('scale must be non-negative');
    }
    const max = 2n * scale + 1n;
    return this.below(max) - scale;
  }
}