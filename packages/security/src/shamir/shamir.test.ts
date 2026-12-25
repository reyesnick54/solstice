import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { shamirCombine, shamirSplit } from './gf256.ts';

describe('Shamir GF(2^8) SLIP-0039 polynomial 0x11B', () => {
  it('recovers a 4-byte secret from any 3 of 5 shares (deterministic coefficients)', () => {
    const secret = Uint8Array.of(0x42, 0x9a, 0x00, 0xff);
    const shares = shamirSplit(secret, {
      threshold: 3,
      shareCount: 5,
      randomByte: (index) => ((index * 17 + 0x2b) & 0xff) || 0x03,
    });
    assert.equal(shares.length, 5);
    const recovered = shamirCombine(shares.slice(0, 3));
    assert.deepEqual(recovered, secret);
    const recoveredAlt = shamirCombine([shares[1]!, shares[3]!, shares[4]!]);
    assert.deepEqual(recoveredAlt, secret);
  });
});