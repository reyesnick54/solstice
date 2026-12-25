import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { shamirCombineGf256, shamirSplitGf256 } from './shamir-gf256.ts';
import { proactiveRenewCustodianShare } from './shamir-proactive.ts';

function detRandom(seed: { n: number }): () => number {
  return () => {
    seed.n = (seed.n * 1103515245 + 12345) & 0x7fffffff;
    return seed.n & 0xff;
  };
}

describe('Shamir GF(2^8) (Shamir 1979 / SLIP-0039 field)', () => {
  it('reconstructs a known secret with threshold shares', () => {
    const secret = Uint8Array.from([0x42, 0x99, 0x01]);
    const shares = shamirSplitGf256({
      secret,
      threshold: 3,
      shareCount: 5,
      randomByte: detRandom({ n: 7 }),
    });
    const picked = [shares[0]!, shares[2]!, shares[4]!];
    const recovered = shamirCombineGf256(picked);
    assert.deepEqual(recovered, secret);
  });

  it('proactive renewal preserves the share lane secret', () => {
    const secret = Uint8Array.from([0xab, 0xcd]);
    const shares = shamirSplitGf256({
      secret,
      threshold: 2,
      shareCount: 3,
      randomByte: detRandom({ n: 11 }),
    });
    const renewed = proactiveRenewCustodianShare({
      share: shares[1]!,
      subThreshold: 2,
      subShareCount: 3,
      randomByte: detRandom({ n: 13 }),
    });
    assert.equal(renewed.x, shares[1]!.x);
    assert.deepEqual(renewed.y, shares[1]!.y);
  });
});