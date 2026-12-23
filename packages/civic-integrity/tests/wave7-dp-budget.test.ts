import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { canonicalizeCegUtcInstant } from '../src/graph/canonical-instant.ts';
import { createSimulationKeyProvider } from '@solstice/security';
import {
  DP_Q32_SCALE,
  deriveDpEpochSeed,
  dpEpochSeedCommitment,
  dpNoiseRng,
  generateHybridKemKeyPair,
  openDpSeed,
  releaseNoisyCount,
  sampleDiscreteLaplace,
  sealDpSeed,
  SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1,
  SkyReyDpBudgetLedger,
} from '../src/privacy/index.ts';

const FIXTURE_DIR = join(dirname(fileURLToPath(import.meta.url)), '../src/privacy/fixtures');
const OPENDP_EPS_1_1 = JSON.parse(
  readFileSync(join(FIXTURE_DIR, 'opendp-discrete-laplace-eps-1-1.json'), 'utf8'),
) as {
  readonly histogram: Record<string, number>;
  readonly epsilon: { readonly num: number; readonly den: number };
};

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

describe('P7.8 discrete Laplace sampler and noisy release', () => {
  const epsilon = Object.freeze({ num: 1n, den: 1n });

  it('matches OpenDP fixture PMF within L1 tolerance under a fixed draw seed', () => {
    const seed = createHash('sha256').update('p7-8-opendp-cross-check').digest();
    const rng = dpNoiseRng(seed, 'fixture-histogram');
    const counts = new Map<string, number>();
    const trials = 12_000;
    for (let i = 0; i < trials; i += 1) {
      const draw = sampleDiscreteLaplace(rng, epsilon);
      const key = draw.toString();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let l1 = 0;
    const keys = new Set([...Object.keys(OPENDP_EPS_1_1.histogram), ...counts.keys()]);
    for (const key of keys) {
      const ref = OPENDP_EPS_1_1.histogram[key] ?? 0;
      const got = (counts.get(key) ?? 0) / trials;
      l1 += Math.abs(ref - got);
    }
    assert.ok(l1 < 0.12, `L1 distance ${l1} vs OpenDP fixture exceeds tolerance`);
  });

  it('is reproducible for an auditor holding the epoch seed and diverges when seed changes', () => {
    const keys = createSimulationKeyProvider({ hmacSecrets: { DATA_ENCRYPTION: 'dd'.repeat(32) } });
    const seedA = deriveDpEpochSeed(keys, 'epoch-a');
    const seedB = deriveDpEpochSeed(keys, 'epoch-b');
    assert.equal(dpEpochSeedCommitment(seedA), dpEpochSeedCommitment(seedA));
    assert.notEqual(dpEpochSeedCommitment(seedA), dpEpochSeedCommitment(seedB));
    const draw = (seed: Uint8Array) =>
      sampleDiscreteLaplace(dpNoiseRng(seed, 'cell:en:basic'), epsilon);
    assert.equal(draw(seedA), draw(seedA));
    assert.notEqual(draw(seedA), draw(seedB));
  });

  it('suppresses small cells and refuses releases that exhaust ε budget', () => {
    const ledger = new SkyReyDpBudgetLedger();
    const scope = Object.freeze({
      datasetId: 'civic.aggregate.verifier_counts.testnet',
      purposeId: 'public_dashboard',
      epochId: 'epoch-dp-release',
    });
    const seed = createHash('sha256').update('release-seed').digest();
    const commitment = dpEpochSeedCommitment(seed);
    const suppressed = releaseNoisyCount({
      ledger,
      scope,
      releaseId: 'rel-small',
      cellKey: 'tier:BASIC',
      trueCount: 9n,
      epsilon,
      seed,
      seedCommitment: commitment,
      releasedAtUtc: NOW,
    });
    assert.equal(suppressed.ok, false);
    if (suppressed.ok) return;
    assert.equal(suppressed.code, 'CELL_SUPPRESSED');

    const ok = releaseNoisyCount({
      ledger,
      scope,
      releaseId: 'rel-ok',
      cellKey: 'tier:ESTABLISHED',
      trueCount: 42n,
      epsilon: { num: DP_Q32_SCALE, den: DP_Q32_SCALE },
      seed,
      seedCommitment: commitment,
      releasedAtUtc: NOW,
    });
    assert.equal(ok.ok, true);
    const exhausted = releaseNoisyCount({
      ledger,
      scope,
      releaseId: 'rel-exhaust',
      cellKey: 'lang:en',
      trueCount: 15n,
      epsilon: { num: 1n, den: 1n },
      seed,
      seedCommitment: commitment,
      releasedAtUtc: NOW,
    });
    assert.equal(exhausted.ok, false);
    if (exhausted.ok) return;
    assert.equal(exhausted.code, 'BUDGET_REFUSED');
    assert.equal(SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1.suppressionThresholdK, 10);
  });
});