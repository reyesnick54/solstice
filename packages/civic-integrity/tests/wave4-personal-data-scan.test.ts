import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { scanSnapshotForPrivatePersonData } from '../src/evidence/personal-data.ts';

describe('Wave 4 personal-data scan (L0)', () => {
  it('quarantines snapshots containing PRIVATE_PERSON_PLANT markers', () => {
    assert.deepEqual(scanSnapshotForPrivatePersonData('clean public record'), { status: 'CLEAR' });
    const quarantined = scanSnapshotForPrivatePersonData('note PRIVATE_PERSON_PLANT: secret');
    assert.equal(quarantined.status, 'QUARANTINED');
    if (quarantined.status !== 'QUARANTINED') return;
    assert.equal(quarantined.reasonCode, 'PRIVATE_PERSON_PLANT');
  });
});