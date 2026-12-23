import { createHash } from 'node:crypto';

import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

/** SHA-256 counter-mode generator (length-prefixed codec parts). */
export class DetRng {
  readonly #tag: string;
  readonly #seed: Uint8Array;
  #counter = 0n;

  constructor(tag: string, seed: Uint8Array) {
    if (tag.length === 0) {
      throw new TypeError('DetRng tag required');
    }
    this.#tag = tag;
    this.#seed = seed;
  }

  nextU64(): bigint {
    const payload = Buffer.concat([
      encodeString(this.#tag),
      encodeU64(BigInt(this.#seed.length)),
      Buffer.from(this.#seed),
      encodeU64(this.#counter),
    ]);
    this.#counter += 1n;
    const digest = createHash('sha256').update(payload).digest();
    let value = 0n;
    for (let index = 0; index < 8; index += 1) {
      value = (value << 8n) | BigInt(digest[index]!);
    }
    return value;
  }

  /** Rejection sampling below n (uniform on [0, n)). */
  below(n: bigint): bigint {
    if (n <= 0n) {
      throw new RangeError('below: n must be positive');
    }
    const limit = ((1n << 64n) / n) * n;
    for (;;) {
      const candidate = this.nextU64();
      if (candidate < limit) {
        return candidate % n;
      }
    }
  }

  /** Uniform Q offset in [-scale, scale]. */
  smallQ(scale: bigint): bigint {
    if (scale < 0n) {
      throw new RangeError('smallQ: scale must be non-negative');
    }
    const draw = this.below(2n * scale + 1n);
    return draw - scale;
  }
}