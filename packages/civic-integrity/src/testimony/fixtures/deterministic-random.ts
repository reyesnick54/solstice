import { createHash } from 'node:crypto';

import {
  brandDeterministicRandomBytes,
  type DeterministicRandomBytes,
} from '../random.ts';

/** Test fixtures only — deterministic RNG for testimony crypto tests. */
export function createDeterministicRandomBytesForTest(seed: Uint8Array): DeterministicRandomBytes {
  let counter = 0;
  const digest = (): Uint8Array => {
    return createHash('sha256')
      .update(Buffer.from([0x54, 0x52]))
      .update(seed)
      .update(Buffer.from(counter.toString(10), 'utf8'))
      .digest();
  };
  return brandDeterministicRandomBytes({
    randomBytes(length: number): Uint8Array {
      const out = new Uint8Array(length);
      let offset = 0;
      while (offset < length) {
        const block = digest();
        counter += 1;
        const take = Math.min(block.length, length - offset);
        out.set(block.subarray(0, take), offset);
        offset += take;
      }
      return out;
    },
  });
}

export { isDeterministicRandomBytes } from '../random.ts';