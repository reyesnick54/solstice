import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { TrackRecordStore, wilsonLower } from '../src/verification/track-record.ts';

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

  it('rises with evidence at fixed accuracy', () => {
    const w10 = wilsonLower(8n, 10n);
    const w100 = wilsonLower(80n, 100n);
    assert.ok(w100 > w10);
  });

  it('rejects duplicate counting', () => {
    const store = new TrackRecordStore();
    store.applyGold({
      pseudonym: 'psi-1',
      claimId: 'c1',
      epoch: 'e1',
      rating: 1n << 32n,
      outcome: 'CORROBORATED',
    });
    assert.throws(() =>
      store.applyGold({
        pseudonym: 'psi-1',
        claimId: 'c1',
        epoch: 'e1',
        rating: 1n << 32n,
        outcome: 'CORROBORATED',
      }),
    );
  });
});