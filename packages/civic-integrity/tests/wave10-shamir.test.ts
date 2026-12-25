import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  gf256Add as gf256AddSec,
  gf256Mul,
  shamirCombineShares,
  shamirLagrangeCoefficientAtZero,
  shamirRandomPolynomialWithConstant,
  shamirSplitSecret,
} from '@solstice/security';

import {
  combineTestimonySharesForVerification,
  splitTestimonyDataKey,
} from '../src/testimony/shares.ts';
import { simulationReconstructTestimonyDataKey } from '../src/testimony/simulation-reconstruct.ts';
import { TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT } from '../src/testimony/simulation-permit.ts';
import { testimonyDataKeyDigest, verifyTestimonyDataKeyCommitment } from '../src/testimony/key-commitment.ts';

const CUSTODIANS = ['cust-a', 'cust-b', 'cust-c', 'cust-d', 'cust-e'] as const;

describe('P10.4 Shamir GF(2^8) testimony data keys', () => {
  test('GF256 known product (AES field)', () => {
    assert.equal(gf256Mul(0x57, 0x13), 0xfe);
  });

  test('3-of-5 split preserves key commitment', () => {
    const dataKey = new Uint8Array(32);
    for (let i = 0; i < dataKey.length; i += 1) {
      dataKey[i] = (i * 11) & 0xff;
    }
    const { keyCommitmentDigest, shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds: CUSTODIANS,
      setVersion: 1,
      randomBytes: {
        randomBytes: (n) => {
          const b = new Uint8Array(n);
          for (let i = 0; i < n; i += 1) {
            b[i] = (i + 1) & 0xff;
          }
          return b;
        },
      },
    });
    assert.equal(keyCommitmentDigest, testimonyDataKeyDigest(dataKey));
    const subset = [shares[0]!, shares[2]!, shares[4]!];
    const recovered = combineTestimonySharesForVerification({ shares: subset });
    assert.ok(verifyTestimonyDataKeyCommitment(recovered, keyCommitmentDigest));
    const sim = simulationReconstructTestimonyDataKey({
      permit: TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT,
      shares: subset,
      expectedCommitmentDigest: keyCommitmentDigest,
    });
    assert.deepEqual(sim, dataKey);
  });

  test('proactive polynomial helpers are deterministic with injected RNG', () => {
    const coeffs = shamirRandomPolynomialWithConstant({
      constantByte: 0x42,
      threshold: 3,
      randomBytes: { randomBytes: () => new Uint8Array([0x11, 0x22]) },
    });
    assert.equal(coeffs[0], 0x42);
    const split = shamirSplitSecret({
      secret: new Uint8Array([0xaa]),
      threshold: 3,
      shareIndexes: [1, 2, 3],
      randomBytes: { randomBytes: () => new Uint8Array([0x55, 0x66]) },
    });
    assert.ok(split.ok);
    const merged = shamirCombineShares({ shares: split.value.shares, threshold: 3 });
    assert.ok(merged.ok);
    assert.equal(merged.value[0], 0xaa);
  });

  test('Lagrange coefficients at zero sum to unity in GF(2^8)', () => {
    const xs = [1, 2, 3];
    let sum = 0;
    for (const xi of xs) {
      sum = gf256AddSec(sum, shamirLagrangeCoefficientAtZero(xs, xi));
    }
    assert.equal(sum, 1);
  });
});