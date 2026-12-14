import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { acceptReyBeamObject, type AcceptReyBeamObjectInput } from './accept-atomic.ts';
import { type ReyBeamAcceptWriteStep } from './accept-atomic-ports.ts';
import {
  MemoryReyBeamAtomicAcceptStore,
  ReyBeamAcceptWriteError,
} from './accept-atomic-memory.ts';
import { runReyBeamAtomicAcceptTransaction } from './accept-atomic-transaction.ts';
import { asReyBeamEnvelopeDigest, asReyBeamObjectKey } from '../ids.ts';
import { asAuthenticatedOriginIdentity, asReyBeamObjectId } from '../object/types.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';

const ACCEPTED_AT = asUtcInstant('2026-03-01T12:00:00.000Z');
const DIGEST = asReyBeamEnvelopeDigest('b'.repeat(64));
const OBJECT_KEY = Object.freeze({
  originIdentity: asAuthenticatedOriginIdentity('origin:device-a'),
  objectId: asReyBeamObjectId('obj-accept-1'),
});

function fixtureInput(): AcceptReyBeamObjectInput {
  const receipt: ScopedReceipt = {
    receipt_id: 'rcpt-pending-1',
    object_key: asReyBeamObjectKey('obj:accept-1'),
    envelope_digest: DIGEST,
    issuer_identity: 'issuer:local-device',
    authorized_scope: 'TRANSPORT_DELIVERY',
    issuer_sequence: '1',
    observation_time: ACCEPTED_AT,
    time_quality: 'DEVICE_CLOCK',
    retention_terms: { policy_id: 'reybeam/wave1', min_retention_until: null },
    result_or_evidence_reference: { kind: 'none' },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:test',
      signature: 'sig:test',
    },
  };
  return {
    inbox: {
      inbox_record_id: 'inbox-1',
      local_device_id: 'device-a',
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      accepted_at: ACCEPTED_AT,
      disposition: 'COMMITTED',
    },
    dedup: {
      envelope_digest: DIGEST,
      object_key: OBJECT_KEY,
      inbox_record_id: 'inbox-1',
      committed_at: ACCEPTED_AT,
    },
    pendingReceipt: {
      pending_receipt_id: 'pending-1',
      inbox_record_id: 'inbox-1',
      object_key: asReyBeamObjectKey('obj:accept-1'),
      receipt,
      pending_since: ACCEPTED_AT,
    },
  };
}

function emptySnapshot(store: MemoryReyBeamAtomicAcceptStore): void {
  const snap = store.snapshot();
  assert.equal(snap.inbox.length, 0);
  assert.equal(snap.dedup.length, 0);
  assert.equal(snap.pendingReceipts.length, 0);
}

describe('ReyBeam accept object (atomic durable writes)', () => {
  for (const step of ['INBOX', 'DEDUP', 'PENDING_RECEIPT'] as const satisfies readonly ReyBeamAcceptWriteStep[]) {
    it(`rolls back when ${step} write fails`, () => {
      const store = new MemoryReyBeamAtomicAcceptStore();
      store.failOnStep = step;
      const input = fixtureInput();
      assert.throws(
        () =>
          runReyBeamAtomicAcceptTransaction(store, (txn) => {
            acceptReyBeamObject(txn, input);
          }),
        (error: unknown) => error instanceof ReyBeamAcceptWriteError && error.step === step,
      );
      emptySnapshot(store);
    });
  }

  it('persists inbox, dedup, and pending receipt exactly once on success', () => {
    const store = new MemoryReyBeamAtomicAcceptStore();
    const input = fixtureInput();
    runReyBeamAtomicAcceptTransaction(store, (txn) => {
      acceptReyBeamObject(txn, input);
    });
    const snap = store.snapshot();
    assert.equal(snap.inbox.length, 1);
    assert.equal(snap.dedup.length, 1);
    assert.equal(snap.pendingReceipts.length, 1);
    assert.deepEqual(snap.inbox[0], input.inbox);
    assert.deepEqual(snap.dedup[0], input.dedup);
    assert.deepEqual(snap.pendingReceipts[0], input.pendingReceipt);
  });

  it('allows explicit begin/commit without persisting before commit', () => {
    const store = new MemoryReyBeamAtomicAcceptStore();
    const input = fixtureInput();
    const txn = store.beginTransaction();
    acceptReyBeamObject(txn, input);
    emptySnapshot(store);
    store.commit(txn);
    const snap = store.snapshot();
    assert.equal(snap.inbox.length, 1);
    assert.equal(snap.dedup.length, 1);
    assert.equal(snap.pendingReceipts.length, 1);
  });

  it('discards staged accept on rollback after partial failure', () => {
    const store = new MemoryReyBeamAtomicAcceptStore();
    const input = fixtureInput();
    const txn = store.beginTransaction();
    store.failOnStep = 'PENDING_RECEIPT';
    assert.throws(() => acceptReyBeamObject(txn, input), ReyBeamAcceptWriteError);
    store.rollback(txn);
    emptySnapshot(store);
  });
});