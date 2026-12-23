import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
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