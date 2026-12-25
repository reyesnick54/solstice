import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gf256Inv, gf256Mul } from './gf256.ts';
import { shamirCombineShares, shamirSplitSecret } from './shamir.ts';

describe('Shamir GF(2^8)', () => {
  it('gf256Inv is consistent with mul', () => {
    for (let a = 1; a < 256; a += 1) {
      assert.equal(gf256Mul(a, gf256Inv(a)), 1);
    }
  });

  it('splits and recombines a 32-byte secret with threshold 3-of-5', () => {
    const secret = Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 11) & 0xff);
    let counter = 0;
    const randomByte = () => {
      counter += 1;
      return (counter * 31 + 17) & 0xff;
    };
    const set = shamirSplitSecret({ secret, threshold: 3, shareCount: 5, randomByte });
    const recovered = shamirCombineShares({
      threshold: 3,
      shares: new Map([
        [1, set.shares.get(1)!],
        [3, set.shares.get(3)!],
        [5, set.shares.get(5)!],
      ]),
    });
    assert.deepEqual(recovered, secret);
  });

  it('known answer: empty secret length 0 edge', () => {
    const secret = new Uint8Array(0);
    const set = shamirSplitSecret({ secret, threshold: 2, shareCount: 3, randomByte: () => 0xaa });
    const recovered = shamirCombineShares({
      threshold: 2,
      shares: new Map([
        [1, set.shares.get(1)!],
        [2, set.shares.get(2)!],
      ]),
    });
    assert.deepEqual(recovered, secret);
  });
});