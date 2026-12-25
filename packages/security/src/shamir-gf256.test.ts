import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gf256Add, gf256Mul, shamirCombineGf256, shamirSplitGf256 } from './shamir-gf256.ts';
import { shamirProactiveRenewGf256 } from './shamir-share-renewal.ts';

describe('Shamir GF(2^8) (Shamir 1979; SLIP-0039 polynomial)', () => {
  it('GF(2^8) multiplication matches known table property', () => {
    assert.equal(gf256Add(0x57, 0x83), 0xd4);
    assert.equal(gf256Mul(0x02, 0x87), 0x15);
  });

  it('splits and recombines a 32-byte secret with threshold 3 of 5', () => {
    const secret = Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 11) & 0xff);
  let counter = 0;
    const split = shamirSplitGf256({
      threshold: 3,
      shareCount: 5,
      secret,
      randomCoefficient: (n) =>
        Uint8Array.from({ length: n }, () => {
          counter += 1;
          return counter & 0xff;
        }),
    });
    assert.ok(split.ok);
    const recombined = shamirCombineGf256(3, split.value);
    assert.ok(recombined.ok);
    assert.deepEqual(recombined.value, secret);
  });

  it('proactive renewal preserves the secret', () => {
    const secret = new TextEncoder().encode('sunrey-testimony-key-32-bytes!!!');
    let counter = 0;
    const split = shamirSplitGf256({
      threshold: 3,
      shareCount: 5,
      secret,
      randomCoefficient: (n) =>
        Uint8Array.from({ length: n }, () => {
          counter += 3;
          return counter & 0xff;
        }),
    });
    assert.ok(split.ok);
    const renewed = shamirProactiveRenewGf256({
      threshold: 3,
      shares: split.value,
      randomCoefficient: (n) =>
        Uint8Array.from({ length: n }, () => {
          counter += 5;
          return counter & 0xff;
        }),
    });
    assert.ok(renewed.ok);
    const fromRenewed = shamirCombineGf256(3, renewed.value);
    assert.ok(fromRenewed.ok);
    assert.deepEqual(fromRenewed.value, secret);
  });
});