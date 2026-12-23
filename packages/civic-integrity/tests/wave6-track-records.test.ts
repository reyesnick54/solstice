import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { CALIBRATION_SPLIT_DOMAIN } from '../src/claim-engine/measurement/types.ts';
import { ONE } from '../src/verification/fixed.ts';
import {
  buildVerifierGoldPoolManifest,
  goldPoolDisjointFromCalibrationSplit,
  goldTaskAssignmentIndistinguishable,
  deterministicGoldPoolItemId,
} from '../src/verification/gold-tasks.ts';
import {
  ballotIsCorrect,
  TrackRecordLedger,
  wilsonLower,
} from '../src/verification/track-record.ts';
import { deriveVerifierPseudonym, type VerifierPseudonym } from '../src/verification/identity.ts';

const vectors = JSON.parse(
  readFileSync(join(import.meta.dirname, 'vectors/wilson-lower.v1.json'), 'utf8'),
) as {
  cases: Array<{ correct: number; total: number; expectedQ32Hex?: string }>;
};

const SECRET = new Uint8Array(32).fill(0x77);
const pseudonym = deriveVerifierPseudonym(SECRET);

describe('P6.4 track records and gold tasks', () => {
  it('wilsonLower matches shared vectors and monotonicity', () => {
    for (const row of vectors.cases) {
      const computed = wilsonLower(row.correct, row.total);
      if (row.total === 0) {
        assert.equal(computed, 0n);
        continue;
      }
      if (row.expectedQ32Hex) {
        assert.equal(computed.toString(16).padStart(8, '0'), row.expectedQ32Hex.toLowerCase());
      }
    }
    const at80 = wilsonLower(80, 100);
    const at800 = wilsonLower(800, 1000);
    assert.ok(at800 > at80);
    assert.equal(wilsonLower(0, 0), 0n);
  });

  it('cold account wilson bound is zero and accuracy updates are idempotent', () => {
    const ledger = new TrackRecordLedger();
    assert.equal(wilsonLower(0, 0), 0n);
    ledger.apply({
      epoch: '2026-W30',
      pseudonym,
      claimId: 'claim.1',
      isGold: false,
      correct: ballotIsCorrect(ONE, 'CORROBORATED'),
    });
    assert.throws(() =>
      ledger.apply({
        epoch: '2026-W30',
        pseudonym,
        claimId: 'claim.1',
        isGold: false,
        correct: true,
      }),
    );
    const leaves = ledger.sealEpoch('2026-W30', [pseudonym as VerifierPseudonym]);
    assert.ok(leaves[0]!.wilsonLowerQ32 > 0n);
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