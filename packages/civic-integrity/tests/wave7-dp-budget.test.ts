import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { createHash } from 'node:crypto';

import { canonicalizeCegUtcInstant } from '../src/graph/canonical-instant.ts';
import {
  DP_Q32_SCALE,
  generateHybridKemKeyPair,
  openDpSeed,
  sealDpSeed,
  SkyReyDpBudgetLedger,
} from '../src/privacy/index.ts';

const NOW = canonicalizeCegUtcInstant('2026-12-23T00:00:00.000Z');

describe('P7.8 DP budget ledger', () => {
  it('consumes ε in Q32 and seals deterministic head digest', () => {
    const ledger = new SkyReyDpBudgetLedger();
    const scope = Object.freeze({
      datasetId: 'civic.aggregate.verifier_counts.testnet',
      purposeId: 'public_dashboard',
      epochId: 'epoch-fixture-001',
    });
    const half = DP_Q32_SCALE / 2n;
    const first = ledger.consume({
      scope,
      releaseId: 'rel-1',
      epsilonDeltaQ32: half,
      queryClass: 'count_histogram',
      consumedAtUtc: NOW,
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    const second = ledger.consume({
      scope,
      releaseId: 'rel-2',
      epsilonDeltaQ32: half,
      queryClass: 'count_histogram',
      consumedAtUtc: NOW,
    });
    assert.equal(second.ok, true);
    const third = ledger.consume({
      scope,
      releaseId: 'rel-3',
      epsilonDeltaQ32: 1n,
      queryClass: 'count_histogram',
      consumedAtUtc: NOW,
    });
    assert.equal(third.ok, false);
    if (third.ok) return;
    assert.equal(third.error.code, 'EPSILON_EXCEEDED');
    const head = ledger.head(scope);
    assert.equal(head.epsilonConsumedQ32, DP_Q32_SCALE.toString());
    assert.match(head.headDigest, /^[0-9a-f]{64}$/u);
    assert.equal(ledger.eventsFor(scope).length, 2);
  });

  it('sealed DP seed round-trips with hybrid KEM recipient secret only', () => {
    const kem = generateHybridKemKeyPair(createHash('sha256').update('wave7-dp-kem').digest());
    const seed = createHash('sha256').update('draw-seed').digest();
    const record = sealDpSeed({
      seedId: 'seed-fixture-001',
      scopeDatasetId: 'civic.aggregate.verifier_counts.testnet',
      seedBytes: seed,
      recipientPublicKey: kem.publicKey,
      keyId: 'simulation-dp-seed',
      keyVersion: 1,
    });
    assert.match(record.recordDigest, /^[0-9a-f]{64}$/u);
    const opened = openDpSeed(kem.secretKey, record);
    assert.equal(opened.equals(seed), true);
    const wrong = generateHybridKemKeyPair(createHash('sha256').update('wrong').digest());
    assert.throws(() => openDpSeed(wrong.secretKey, record));
  });
});
describe('P7.8 exact discrete Laplace releases', async () => {
  const { sampleDiscreteLaplace, bernoulliExpNeg, releaseCount, epsilonToQ32Ceil } = await import('../src/privacy/dp.ts');
  const { SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1 } = await import('../src/privacy/params.ts');
  const { SkyReyDpBudgetLedger } = await import('../src/privacy/dp-budget.ts');
  const { DetRng } = await import('../src/verification/fixed.ts');

  it('Bernoulli(exp(-gamma)) matches its probability (statistical check, floats only in the test)', () => {
    const rng = new DetRng('test/bern', Buffer.alloc(32, 1));
    for (const [num, den] of [[1n, 2n], [1n, 1n], [5n, 2n]] as const) {
      let hits = 0;
      const n = 20_000;
      for (let i = 0; i < n; i += 1) if (bernoulliExpNeg(rng, num, den)) hits += 1;
      const p = Math.exp(-Number(num) / Number(den));
      assert.ok(Math.abs(hits / n - p) < 4 * Math.sqrt((p * (1 - p)) / n), `gamma ${num}/${den}: ${hits / n} vs ${p}`);
    }
  });

  it('discrete Laplace frequencies match the exact pmf for epsilon = 1/2 and 1', () => {
    for (const eps of [{ num: 1n, den: 2n }, { num: 1n, den: 1n }]) {
      const rng = new DetRng('test/dlap', Buffer.alloc(32, 2));
      const n = 30_000;
      const counts = new Map<bigint, number>();
      for (let i = 0; i < n; i += 1) {
        const x = sampleDiscreteLaplace(rng, eps);
        counts.set(x, (counts.get(x) ?? 0) + 1);
      }
      const e = Number(eps.num) / Number(eps.den);
      const z = (1 - Math.exp(-e)) / (1 + Math.exp(-e));
      for (const x of [-2n, -1n, 0n, 1n, 2n]) {
        const p = z * Math.exp(-e * Math.abs(Number(x)));
        const got = (counts.get(x) ?? 0) / n;
        assert.ok(Math.abs(got - p) < 4 * Math.sqrt((p * (1 - p)) / n), `eps ${e} x ${x}: ${got} vs ${p}`);
      }
    }
  });

  it('suppresses small cells without spending budget, refuses when budgets run out, and reproduces with the seed', () => {
    const params = { ...SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1, defaultEpsilonLimitQ32: 1n << 32n, lifetimeEpsilonLimitQ32: 2n << 32n };
    const ledger = new SkyReyDpBudgetLedger(params);
    const scope = { datasetId: 'verifiers_by_issuer', purposeId: 'transparency', epochId: 'epoch:dp:1' };
    const seed = Buffer.alloc(32, 7);
    const base = { ledger, params, scope, epochSeed: seed, releasedAtUtc: asUtcInstant('2026-07-20T00:00:00.000Z') };
    const small = releaseCount({ ...base, releaseId: 'r0', cellKey: 'issuer.tiny', trueCount: 3n, epsilon: { num: 1n, den: 2n } });
    assert.ok(small.ok && small.release.suppressed && small.release.noisyCount === null);
    assert.equal(ledger.head(scope).epsilonConsumedQ32, '0');
    const a = releaseCount({ ...base, releaseId: 'r1', cellKey: 'issuer.a', trueCount: 120n, epsilon: { num: 1n, den: 2n } });
    assert.ok(a.ok && !a.release.suppressed);
    assert.equal(ledger.head(scope).epsilonConsumedQ32, epsilonToQ32Ceil({ num: 1n, den: 2n }).toString());
    const epochOver = releaseCount({ ...base, releaseId: 'r2', cellKey: 'issuer.b', trueCount: 120n, epsilon: { num: 1n, den: 1n } });
    assert.ok(!epochOver.ok && epochOver.code === 'EPOCH_BUDGET_REFUSED');
    const scope2 = { ...scope, epochId: 'epoch:dp:2' };
    assert.ok(releaseCount({ ...base, scope: scope2, releaseId: 'r3', cellKey: 'issuer.a', trueCount: 120n, epsilon: { num: 1n, den: 1n } }).ok);
    const scope3 = { ...scope, epochId: 'epoch:dp:3' };
    const lifetimeOver = releaseCount({ ...base, scope: scope3, releaseId: 'r4', cellKey: 'issuer.a', trueCount: 120n, epsilon: { num: 1n, den: 1n } });
    assert.ok(!lifetimeOver.ok && lifetimeOver.code === 'LIFETIME_BUDGET_REFUSED');
    const replay = releaseCount({ ...base, ledger: new SkyReyDpBudgetLedger(params), releaseId: 'r1', cellKey: 'issuer.a', trueCount: 120n, epsilon: { num: 1n, den: 2n } });
    assert.ok(a.ok && replay.ok && a.release.noisyCount === replay.release.noisyCount);
  });

  it('agrees with the committed OpenDP 0.17 histogram for epsilon = 1 (L1 distance)', async () => {
    const { readFileSync } = await import('node:fs');
    const fixture = JSON.parse(readFileSync(new URL('../src/privacy/fixtures/opendp-discrete-laplace-eps-1-1.json', import.meta.url), 'utf8')) as {
      histogram: Record<string, number>;
    };
    const rng = new DetRng('test/opendp-crosscheck', Buffer.alloc(32, 5));
    const n = 30_000;
    const counts = new Map<string, number>();
    for (let i = 0; i < n; i += 1) {
      const x = sampleDiscreteLaplace(rng, { num: 1n, den: 1n }).toString();
      counts.set(x, (counts.get(x) ?? 0) + 1);
    }
    let l1 = 0;
    for (const key of new Set([...Object.keys(fixture.histogram), ...counts.keys()])) {
      l1 += Math.abs((counts.get(key) ?? 0) / n - (fixture.histogram[key] ?? 0));
    }
    assert.ok(l1 < 0.05, `L1 ${l1}`);
  });
});
