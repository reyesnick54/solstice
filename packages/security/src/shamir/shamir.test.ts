import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { gf256Mul } from './gf256.ts';
import { shamirCombineShares, shamirSplitSecret } from './shamir.ts';

describe('GF(2^8) AES polynomial (0x11B)', () => {
  test('Rijndael spot check: 0x57 * 0x13 = 0xfe', () => {
    assert.equal(gf256Mul(0x57, 0x13), 0xfe);
  });
});

describe('Shamir 1979 over GF(2^8)', () => {
  test('3-of-5 byte-wise roundtrip', () => {
    const secret = Buffer.from('0123456789abcdef0123456789abcdef', 'hex');
    const split = shamirSplitSecret({
      secret,
      threshold: 3,
      shareIndexes: [1, 2, 3, 4, 5],
      randomBytes: {
        randomBytes: (n) => {
          const out = new Uint8Array(n);
          for (let i = 0; i < n; i += 1) {
            out[i] = (i * 17 + 3) & 0xff;
          }
          return out;
        },
      },
    });
    assert.ok(split.ok);
    const combined = shamirCombineShares({
      shares: [split.value.shares[0]!, split.value.shares[2]!, split.value.shares[4]!],
      threshold: 3,
    });
    assert.ok(combined.ok);
    assert.deepEqual(Buffer.from(combined.value), secret);
  });
});