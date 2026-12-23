import { createHash } from 'node:crypto';

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { ONE } from './fixed.ts';

function encodePart(part: string | bigint): Buffer {
  if (typeof part === 'bigint') {
    const out = Buffer.alloc(8);
    out.writeBigUInt64BE(part);
    return out;
  }
  return encodeString(part);
}

function digestCounter(tag: string, seed: string, counter: bigint): Buffer {
  return createHash('sha256')
    .update(Buffer.concat([encodePart(tag), encodePart(seed), encodePart(counter)]))
    .digest();
}

/** Deterministic epoch-beacon RNG (SHA-256 counter mode, rejection sampling). */
export class DetRng {
  readonly #tag: string;
  readonly #seed: string;
  #counter = 0n;

  constructor(tag: string, seed: string) {
    if (!tag || !seed) {
      throw new TypeError('DetRng tag and seed must be non-empty');
    }
    this.#tag = tag;
    this.#seed = seed;
  }

  nextU64(): bigint {
    const digest = digestCounter(this.#tag, this.#seed, this.#counter);
    this.#counter += 1n;
    return digest.readBigUInt64BE(0);
  }

  /** Uniform in [0, n) without modulo bias. */
  below(n: bigint): bigint {
    if (n <= 0n) {
      throw new RangeError('below: n must be positive');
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

  /** Uniform perturbation in (−scale, scale) on the Q32 lattice step `ONE / scale`. */
  smallQ(scale: bigint): bigint {
    if (scale <= 0n) {
      throw new RangeError('smallQ: scale must be positive');
    }
    const range = scale * 2n + 1n;
    const draw = this.below(range);
    return draw - scale;
  }
}

export function epochBeaconRng(epochId: string, scenarioSeed: string): DetRng {
  return new DetRng(`sunrey/civic/epoch_beacon/v1`, `${scenarioSeed}|${epochId}`);
}