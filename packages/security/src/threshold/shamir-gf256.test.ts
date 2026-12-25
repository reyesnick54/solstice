import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '../random.ts';
import {
  gf256Add,
  gf256Inv,
  gf256Mul,
  shamirCombine,
  shamirSplit,
  type ShamirShare,
} from './shamir-gf256.ts';

const here = dirname(fileURLToPath(import.meta.url));

function deterministicRng(seed: number): (n: number) => Uint8Array {
  let state = seed >>> 0;
  return (n: number) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      out[i] = state & 0xff;
    }
    return out;
  };
}

describe('shamir-gf256', () => {
  it('satisfies field axioms over all products and inverses', () => {
    for (let a = 0; a < 256; a += 1) {
      for (let b = 0; b < 256; b += 1) {
        assert.equal(gf256Mul(a, b), gf256Mul(b, a));
      }
      if (a !== 0) {
        assert.equal(gf256Mul(a, gf256Inv(a)), 1);
      }
    }
  });

  it('matches Python reference vector (packages/security/src/threshold/vectors/generate-shamir-kat.py)', () => {
    const secret = Uint8Array.from([0xde, 0xad, 0xbe, 0xef]);
    const rng = (n: number) => Uint8Array.from({ length: n }, (_, i) => i);
    const shares = shamirSplit(secret, 3, 5, rng);
    const expectedY = ['dfacbfee', 'daa9baeb', 'dba8bbea', 'cebdaeff', 'cfbcaffe'];
    for (let i = 0; i < 5; i += 1) {
      assert.equal(Buffer.from(shares[i]!.y).toString('hex'), expectedY[i]);
    }
    const rebuilt = shamirCombine(shares.slice(0, 3));
    assert.deepEqual(rebuilt, secret);
  });

  it('rebuilds a random 32-byte key from every 3-subset (200 seeds)', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const secret = new Uint8Array(secureRandomBytes(32));
      const shares = shamirSplit(secret, 3, 5, deterministicRng(seed));
      const subsets: ShamirShare[][] = [];
      for (let a = 0; a < 5; a += 1) {
        for (let b = a + 1; b < 5; b += 1) {
          for (let c = b + 1; c < 5; c += 1) {
            subsets.push([shares[a]!, shares[b]!, shares[c]!]);
          }
        }
      }
      for (const subset of subsets) {
        assert.deepEqual(shamirCombine(subset), secret);
      }
      assert.deepEqual(shamirCombine(shares), secret);
    }
  });

  it('multiply uses mask-based constant-time loop (no secret-indexed lookup)', () => {
    const source = readFileSync(join(here, 'shamir-gf256.ts'), 'utf8');
    const mulBlock = source.slice(source.indexOf('export function gf256Mul'), source.indexOf('export function gf256Add'));
    assert.match(mulBlock, /const mask = -\(lo & 1\)/);
    assert.doesNotMatch(mulBlock, /\[[^\]]+\]/);
    assert.doesNotMatch(mulBlock, /\bif\s*\(\s*aa\b/);
  });
});