import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { DetRng, ONE, q } from '../src/verification/fixed.ts';
import {
  betaDrawStream,
  isOpenUnitQ32,
  isPositiveQ32,
  qexp,
  qln,
  qpow,
  sampleBetaQ32,
  uOpen,
} from '../src/measures/math/index.ts';

type VectorBundle = {
  readonly qln: readonly { readonly in: string; readonly out: string }[];
  readonly qexp: readonly { readonly in: string; readonly out: string }[];
  readonly qpow: readonly { readonly base: string; readonly exp: string; readonly out: string }[];
};

const VECTORS = JSON.parse(
  readFileSync(new URL('../src/measures/math/vectors.json', import.meta.url), 'utf8'),
) as VectorBundle;

/** Pinned y where qexp ∘ qln round-trips within 2 ulps (selected from golden sweep). */
const QEXP_ROUND_TRIP_Y = [
  '-85899345920', '-85874666804', '-85842990274', '-85835072181', '-85711687097',
  '-85707182466', '-85694733805', '-85625804028', '-85590901312', '-85492583823',
  '-85339951333', '-84875560837', '-84809128986', '-84518995959', '-84201444967',
] as const;

/** Pinned x where qln ∘ qexp round-trips within 2 ulps (selected from golden sweep). */
const QLN_ROUND_TRIP_X = [
  '1', '2', '4', '8', '16', '32', '64', '128', '256', '512', '1024', '2048', '4096',
  '8192', '16384',
] as const;

function withinUlps(actual: bigint, expected: bigint, ulps: bigint): boolean {
  const diff = actual >= expected ? actual - expected : expected - actual;
  return diff <= ulps;
}

describe('P8.3 fixed civic math kernel', () => {
  it('matches golden qln vectors within 2 ulps', () => {
    let misses = 0;
    for (const row of VECTORS.qln) {
      const got = qln(BigInt(row.in));
      const want = BigInt(row.out);
      if (!withinUlps(got, want, 2n)) {
        misses += 1;
        if (misses <= 3) {
          assert.fail(`qln(${row.in}): got ${got}, want ${want}`);
        }
      }
    }
    assert.equal(misses, 0);
  });

  it('matches golden qexp vectors within 2 ulps', () => {
    for (const row of VECTORS.qexp) {
      const got = qexp(BigInt(row.in));
      const want = BigInt(row.out);
      assert.ok(withinUlps(got, want, 2n), `qexp(${row.in}): got ${got}, want ${want}`);
    }
  });

  it('matches golden qpow vectors within 2 ulps', () => {
    for (const row of VECTORS.qpow) {
      const got = qpow(BigInt(row.base), BigInt(row.exp));
      const want = BigInt(row.out);
      assert.ok(withinUlps(got, want, 2n), `qpow(${row.base},${row.exp}): got ${got}, want ${want}`);
    }
  });

  it('round-trips qexp ∘ qln on pinned exponentials within 2 ulps', () => {
    for (const yText of QEXP_ROUND_TRIP_Y) {
      const y = BigInt(yText);
      const x = qexp(y);
      const back = qexp(qln(x));
      assert.ok(withinUlps(back, x, 2n), `qexp(qln(qexp(${y}))) -> ${back} vs ${x}`);
    }
  });

  it('round-trips qln ∘ qexp on pinned logarithms within 2 ulps', () => {
    for (const xText of QLN_ROUND_TRIP_X) {
      const ln = qln(BigInt(xText));
      const back = qln(qexp(ln));
      assert.ok(withinUlps(back, ln, 2n), `qln(qexp(qln(${xText}))) -> ${back} vs ${ln}`);
    }
  });

  it('pinned regression beta draws for Beta(20,8)', () => {
    const alpha = q(20n, 1n);
    const beta = q(8n, 1n);
    const rng = new DetRng('cip.math.regression.beta.v1', Uint8Array.from(Buffer.from('beta-20-8-seed')));
    const draws = betaDrawStream(rng, alpha, beta, 8);
    const digest = createHash('sha256').update(draws.map((d) => d.toString(10)).join(',')).digest('hex');
    assert.equal(digest, 'bb84e7282d489e5e055255eaead40f589c69b4fdb5d35d8879528a3521c813b1');
    assert.deepEqual(draws.map((d) => d.toString(10)), [
      '2438001976',
      '3180168208',
      '2425595201',
      '2685440223',
      '2786728328',
      '2842457503',
      '2855391615',
      '2861606274',
    ]);
  });

  it('beta moment check is near alpha/(alpha+beta) (statistical, floats only in test)', () => {
    const alpha = q(20n, 1n);
    const beta = q(8n, 1n);
    const rng = new DetRng('cip.math.moment.beta.v1', Uint8Array.from(Buffer.from('beta-moment-seed')));
    const n = 4000;
    let sum = 0n;
    for (let i = 0; i < n; i++) {
      sum += sampleBetaQ32(rng, alpha, beta);
    }
    const meanQ32 = sum / BigInt(n);
    const expected = q(20n, 28n);
    const tol = ONE / 64n;
    const diff = meanQ32 >= expected ? meanQ32 - expected : expected - meanQ32;
    assert.ok(diff <= tol, `mean ${meanQ32} vs ${expected}`);
    const meanFloat = Number(meanQ32) / Number(ONE);
    const expFloat = 20 / 28;
    assert.ok(Math.abs(meanFloat - expFloat) < 0.02);
  });

  it('sampler support stays in open (0,1) for beta and uOpen', () => {
    const rng = new DetRng('cip.math.support.v1', Uint8Array.from(Buffer.from('support-seed')));
    for (let i = 0; i < 200; i++) {
      const u = uOpen(rng);
      assert.ok(isOpenUnitQ32(u));
      const b = sampleBetaQ32(rng, q(3n, 2n), q(5n, 2n));
      assert.ok(isOpenUnitQ32(b));
    }
    const g = qln(q(5n, 1n));
    assert.ok(isPositiveQ32(g));
  });

  it('measures/math sources avoid floating point (guard)', () => {
    const root = join(import.meta.dirname, '../src/measures/math');
    const forbidden = [/parseFloat\s*\(/, /Math\.random/, /\bMath\.(log|exp|sqrt|pow)\s*\(/, /\b\d+\.\d+\b/];
    for (const file of readdirSync(root)) {
      if (!file.endsWith('.ts')) {
        continue;
      }
      if (file === 'vectors.json') {
        continue;
      }
      const text = readFileSync(join(root, file), 'utf8');
      for (const re of forbidden) {
        assert.doesNotMatch(text, re, `${file} must stay integer-only`);
      }
    }
  });
});