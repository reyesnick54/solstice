import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { asReyBeamEnvelopeDigest, asReyBeamObjectId } from '../ids.ts';
import {
  createDurableConflictQuarantine,
  envelopeDigestConflict,
  type DurableObjectArrival,
} from './quarantine.ts';

const T0 = asUtcInstant('2026-12-14T16:00:00.000Z');
const T1 = asUtcInstant('2026-12-14T16:00:01.000Z');

function arrival(
  objectId: string,
  digest: string,
  arrivalRef: string,
): DurableObjectArrival {
  return Object.freeze({
    object_id: asReyBeamObjectId(objectId),
    envelope_digest: asReyBeamEnvelopeDigest(digest),
    arrival_ref: arrivalRef,
  });
}

describe('ReyBeam durable conflict quarantine', () => {
  it('detects envelope digest conflict for the same object_id', () => {
    const left = arrival('obj-1', 'digest-a', 'ref-a');
    const right = arrival('obj-1', 'digest-b', 'ref-b');
    assert.equal(envelopeDigestConflict(left, right), true);
    assert.equal(envelopeDigestConflict(left, arrival('obj-2', 'digest-b', 'ref-c')), false);
    assert.equal(envelopeDigestConflict(left, arrival('obj-1', 'digest-a', 'ref-d')), false);
  });

  it('quarantines a conflicting pair and applies neither', () => {
    const quarantine = createDurableConflictQuarantine();
    const first = arrival('obj-conflict', 'digest-first', 'store/wal/1');
    const second = arrival('obj-conflict', 'digest-second', 'store/wal/2');

    assert.equal(quarantine.ingest(first, T0).kind, 'applied');
    assert.equal(quarantine.appliedDigest(first.object_id), first.envelope_digest);

    const outcome = quarantine.ingest(second, T1);
    assert.equal(outcome.kind, 'quarantined');
    if (outcome.kind !== 'quarantined') {
      throw new Error('expected quarantine');
    }

    assert.equal(quarantine.isQuarantined(first.object_id), true);
    assert.equal(quarantine.appliedDigest(first.object_id), null);
    assert.equal(outcome.conflict.object_id, first.object_id);
    assert.deepEqual([...outcome.conflict.envelope_digests].sort(), ['digest-first', 'digest-second']);
    assert.match(outcome.conflict.arrival_refs.join(','), /store\/wal\/1/);
    assert.match(outcome.conflict.arrival_refs.join(','), /store\/wal\/2/);
    assert.equal(outcome.conflict.reason, 'ENVELOPE_DIGEST_CONFLICT');
  });

  it('does not quarantine a non-conflicting duplicate', () => {
    const quarantine = createDurableConflictQuarantine();
    const binding = arrival('obj-dup', 'digest-same', 'store/wal/10');

    assert.equal(quarantine.ingest(binding, T0).kind, 'applied');
    const duplicate = arrival('obj-dup', 'digest-same', 'store/wal/11');
    assert.equal(quarantine.ingest(duplicate, T1).kind, 'duplicate');
    assert.equal(quarantine.isQuarantined(binding.object_id), false);
    assert.equal(quarantine.appliedDigest(binding.object_id), binding.envelope_digest);
    assert.equal(quarantine.listConflicts().length, 0);
  });
});