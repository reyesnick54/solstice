import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';
import {
  commitObjectProcessed,
  createInMemoryReyBeamDedupStore,
  dedupIdentityFromApplication,
  evaluateObjectDelivery,
  tombstoneObjectKey,
  withIdempotentObjectDelivery,
} from './dedup.ts';

const NOW = asUtcInstant('2026-12-14T16:00:00.000Z');
const LATER = asUtcInstant('2026-12-14T17:00:00.000Z');

const IDENTITY_ALPHA = Object.freeze({
  object_key: asReyBeamObjectKey('origin:alice|obj:payment-1'),
  envelope_digest: asReyBeamEnvelopeDigest('sha256:alpha-envelope'),
});

describe('ReyBeam durable object deduplication', () => {
  it('processes a delivery once and treats an identical re-delivery as duplicate', () => {
    const store = createInMemoryReyBeamDedupStore();
    let effects = 0;

    const first = withIdempotentObjectDelivery(store, IDENTITY_ALPHA, NOW, () => {
      effects += 1;
      return 'ok';
    });
    assert.equal(first.disposition, 'processed');
    assert.equal(first.value, 'ok');
    assert.equal(effects, 1);

    assert.equal(evaluateObjectDelivery(store, IDENTITY_ALPHA).outcome, 'duplicate');

    const second = withIdempotentObjectDelivery(store, IDENTITY_ALPHA, LATER, () => {
      effects += 1;
      return 'should-not-run';
    });
    assert.equal(second.disposition, 'duplicate');
    assert.equal(second.value, undefined);
    assert.equal(effects, 1);
  });

  it('ignores a duplicate after a tombstone instead of reprocessing', () => {
    const store = createInMemoryReyBeamDedupStore();
    let effects = 0;

    assert.equal(
      withIdempotentObjectDelivery(store, IDENTITY_ALPHA, NOW, () => {
        effects += 1;
      }).disposition,
      'processed',
    );
    assert.equal(effects, 1);

    tombstoneObjectKey(store, {
      object_key: IDENTITY_ALPHA.object_key,
      envelope_digest: IDENTITY_ALPHA.envelope_digest,
      reason: 'spent',
      tombstoned_at: LATER,
    });

    assert.equal(evaluateObjectDelivery(store, IDENTITY_ALPHA).outcome, 'tombstoned');

    const afterTombstone = withIdempotentObjectDelivery(store, IDENTITY_ALPHA, LATER, () => {
      effects += 1;
    });
    assert.equal(afterTombstone.disposition, 'ignored_tombstone');
    assert.equal(effects, 1);
  });

  it('ignores a first delivery when the object_key is already tombstoned (expired)', () => {
    const store = createInMemoryReyBeamDedupStore();
    tombstoneObjectKey(store, {
      object_key: IDENTITY_ALPHA.object_key,
      envelope_digest: IDENTITY_ALPHA.envelope_digest,
      reason: 'expired',
      tombstoned_at: NOW,
    });

    let effects = 0;
    const result = withIdempotentObjectDelivery(store, IDENTITY_ALPHA, LATER, () => {
      effects += 1;
    });
    assert.equal(result.disposition, 'ignored_tombstone');
    assert.equal(effects, 0);
    assert.equal(store.getProcessedRecord(IDENTITY_ALPHA.object_key), undefined);
  });

  it('maps application object identity into dedup identity', () => {
    const mapped = dedupIdentityFromApplication({
      object_id: asReyBeamObjectId('obj:ignored-for-dedup'),
      object_key: IDENTITY_ALPHA.object_key,
      envelope_digest: IDENTITY_ALPHA.envelope_digest,
    });
    assert.deepEqual(mapped, IDENTITY_ALPHA);
  });

  it('supports crash-recovery style restore of in-memory dedup state', () => {
    const store = createInMemoryReyBeamDedupStore();
    commitObjectProcessed(store, IDENTITY_ALPHA, NOW);
    const snap = store.snapshot();

    const recovered = createInMemoryReyBeamDedupStore();
    recovered.restore(snap);
    assert.equal(evaluateObjectDelivery(recovered, IDENTITY_ALPHA).outcome, 'duplicate');
  });
});