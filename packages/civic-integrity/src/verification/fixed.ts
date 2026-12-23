/**
 * Q32.32 fixed-point and deterministic RNG for Wave 6 PoBV (length-prefixed SHA-256 counter mode).
 */

import { createHash } from 'node:crypto';

import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

export const ONE = 1n << 32n;

export function q(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) {
    throw new RangeError('q: denominator zero');
  }
  return (numerator * ONE) / denominator;
}

export function qmul(a: bigint, b: bigint): bigint {
  return (a * b) / ONE;
}

/** Floor division; throws when divisor is zero. */
export function qdiv(a: bigint, b: bigint): bigint {
  if (b === 0n) {
    throw new RangeError('qdiv: divisor zero');
  }
  return (a * ONE) / b;
}

export function isqrt(value: bigint): bigint {
  if (value < 0n) {
    throw new RangeError('isqrt: negative');
  }
  if (value < 2n) {
    return value;
  }
  let x0 = value;
  let x1 = (x0 + value / x0) >> 1n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + value / x0) >> 1n;
  }
  return x0;
}

export function qsqrt(a: bigint): bigint {
  return isqrt(a * ONE);
}

function rngPayload(tag: string, seed: string, counter: bigint): Buffer {
  return Buffer.concat([encodeString(tag), encodeString(seed), encodeU64(counter)]);
}

/** SHA-256 counter-mode generator with rejection sampling (no modulo bias). */
export class DetRng {
  private counter = 0n;
  private readonly tag: string;
  private readonly seed: string;

  constructor(tag: string, seed: string) {
    this.tag = tag;
    this.seed = seed;
  }

  nextU64(): bigint {
    const digest = createHash('sha256').update(rngPayload(this.tag, this.seed, this.counter)).digest();
    this.counter += 1n;
    let value = 0n;
    for (let i = 0; i < 8; i += 1) {
      value = (value << 8n) | BigInt(digest[i]!);
    }
    return value;
  }

  below(n: bigint): bigint {
    if (n <= 0n) {
      throw new RangeError('below: n must be positive');
    }
    const limit = (1n << 64n) / n;
    const threshold = limit * n;
    for (;;) {
      const draw = this.nextU64();
      if (draw < threshold) {
        return draw % n;
      }
    }
  }

  smallQ(scale: bigint): bigint {
    return this.below(2n * scale + 1n) - scale;
  }
}

export function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}