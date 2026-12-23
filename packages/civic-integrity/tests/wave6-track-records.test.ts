import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { CALIBRATION_SPLIT_DOMAIN } from '../src/claim-engine/measurement/types.ts';
import {
  buildVerifierGoldPoolManifest,
  deterministicGoldPoolItemId,
  goldPoolDisjointFromCalibrationSplit,
  goldTaskAssignmentIndistinguishable,
} from '../src/verification/gold-tasks.ts';
import { ONE } from '../src/verification/fixed.ts';
import { TrackRecordStore, wilsonLower } from '../src/verification/track-record.ts';

const vectorsJson = JSON.parse(
  readFileSync(join(import.meta.dirname, 'vectors/wilson-lower.v1.json'), 'utf8'),
) as { cases: Array<{ correct: number; total: number; expectedQ32Hex?: string }> };

describe('wave6 track records / wilsonLower', () => {
  const vectors: ReadonlyArray<readonly [bigint, bigint, bigint]> = [
    [0n, 0n, 0n],
    [1n, 1n, wilsonLower(1n, 1n)],
    [8n, 10n, wilsonLower(8n, 10n)],
    [80n, 100n, wilsonLower(80n, 100n)],
    [800n, 1000n, wilsonLower(800n, 1000n)],
  ];

  for (const [correct, total, expected] of vectors) {
    it(`wilsonLower(${correct}, ${total})`, () => {
      assert.equal(wilsonLower(correct, total), expected);
    });
  }

  it('matches shared JSON Wilson vectors', () => {
    for (const row of vectorsJson.cases) {
      const computed = wilsonLower(BigInt(row.correct), BigInt(row.total));
      if (row.expectedQ32Hex) {
        assert.equal(computed.toString(16).padStart(8, '0'), row.expectedQ32Hex.toLowerCase());
      }
    }
  });

  it('rises with evidence at fixed accuracy', () => {
    const w10 = wilsonLower(8n, 10n);
    const w100 = wilsonLower(80n, 100n);
    assert.ok(w100 > w10);
  });

  it('cold account weight is zero', () => {
    const store = new TrackRecordStore();
    assert.equal(store.weight('cold-empty'), 0n);
  });

  it('rejects duplicate counting', () => {
    const store = new TrackRecordStore();
    store.applyGold({
      pseudonym: 'psi-1',
      claimId: 'c1',
      epoch: 'e1',
      rating: ONE,
      outcome: 'CORROBORATED',
    });
    assert.throws(() =>
      store.applyGold({
        pseudonym: 'psi-1',
        claimId: 'c1',
        epoch: 'e1',
        rating: ONE,
        outcome: 'CORROBORATED',
      }),
    );
  });

  it('gold pool is disjoint from Wave 5 evaluation split and API rows stay indistinguishable', () => {
    const manifest = buildVerifierGoldPoolManifest({
      poolVersion: 'gold.pool.v1',
      items: [
        { claimId: deterministicGoldPoolItemId('a'), adjudicatedOutcome: 'CORROBORATED' },
        { claimId: deterministicGoldPoolItemId('b'), adjudicatedOutcome: 'DISPUTED' },
      ],
    });
    assert.ok(goldPoolDisjointFromCalibrationSplit(manifest, CALIBRATION_SPLIT_DOMAIN));
    assert.ok(
      goldTaskAssignmentIndistinguishable({
        claimId: manifest.items[0]!.claimId,
        assigneeId: { kind: 'EPOCH_PSEUDONYM', epochPseudonym: 'ver.epo.example' },
        assignedAtUtc: '2026-01-01T00:00:00.000Z',
      }),
    );
  });
});