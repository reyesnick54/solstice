/**
 * Q32.32 fixed-point helpers for PoBV (Wave 6). Floor division throughout.
 */

import { createHash } from 'node:crypto';

import { encodeString } from '@solstice/sunrey-chain/blocks';

export const ONE = 1n << 32n;

export function q(n: bigint, d: bigint): bigint {
  if (d === 0n) {
    throw new RangeError('q divisor zero');
  }
  return floorDiv(n * ONE, d);
}

/** Integer floor division (rounds toward negative infinity, unlike BigInt `/`). */
export function floorDiv(n: bigint, d: bigint): bigint {
  if (d === 0n) {
    throw new RangeError('floorDiv divisor zero');
  }
  const quotient = n / d;
  return n % d !== 0n && (n < 0n) !== (d < 0n) ? quotient - 1n : quotient;
}

/** floor(a·b / ONE): arithmetic shift right by 32, exact floor for negative values too. */
export function qmul(a: bigint, b: bigint): bigint {
  return (a * b) >> 32n;
}

/** floor(a·ONE / b), rounding toward negative infinity; b must be non-zero. */
export function qdiv(a: bigint, b: bigint): bigint {
  if (b === 0n) {
    throw new RangeError('qdiv divisor zero');
  }
  return floorDiv(a * ONE, b);
}

export function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isqrt(n: bigint): bigint {
  if (n < 0n) {
    throw new RangeError('isqrt negative');
  }
  if (n === 0n) {
    return 0n;
  }
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
}

export function qsqrt(a: bigint): bigint {
  if (a < 0n) {
    throw new RangeError('qsqrt negative');
  }
  return isqrt(a * ONE);
}

function rngPayload(tag: string, seed: Uint8Array, counter: bigint): Buffer {
  return Buffer.concat([encodeString(tag), seed, encodeString(counter.toString(10))]);
}

/** SHA-256 counter-mode generator; rejection sampling below(n) avoids modulo bias. */
export class DetRng {
  private counter = 0n;
  private readonly tag: string;
  private readonly seed: Uint8Array;

  constructor(tag: string, seed: Uint8Array) {
    this.tag = tag;
    this.seed = seed;
  }

  nextU64(): bigint {
    const digest = createHash('sha256').update(rngPayload(this.tag, this.seed, this.counter)).digest();
    this.counter += 1n;
    return digest.readBigUInt64BE(0);
  }

  below(n: bigint): bigint {
    if (n <= 0n) {
      throw new RangeError('below requires positive n');
    }
    // Reference A4–A8: accept samples below floor(2^64 / n)·n, then reduce modulo n (no bias).
    const max = ((1n << 64n) / n) * n;
    for (;;) {
      const sample = this.nextU64();
      if (sample < max) {
        return sample % n;
      }
    }
  }

  smallQ(scale: bigint): bigint {
    const span = 2n * scale + 1n;
    return this.below(span) - scale;
  }
}

export function sideQ32(x: bigint): 0 | 1 {
  return x >= ONE / 2n ? 1 : 0;
}