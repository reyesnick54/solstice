import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import { createImmutableApplicationObject } from '../application/application-object.ts';
import {
  asReyBeamAttemptId,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  asReyBeamTransportProfile,
} from '../ids.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import { createTransportAttempt } from '../transport/transport-attempt.ts';

import {
  asReyBeamDurablePorts,
  createInMemoryReyBeamDurableStores,
  type ReyBeamDurablePorts,
} from './in-memory.ts';
import type {
  DedupIndex,
  InboxStore,
  OutboxStore,
  PendingReceiptStore,
  QuarantineStore,
} from './ports.ts';

const DIGEST_HEX = 'b'.repeat(64);
const OBS = asUtcInstant('2026-12-14T16:00:00.000Z');

function sampleObject() {
  return createImmutableApplicationObject({
    object_id: asReyBeamObjectId('obj-durable-1'),
    object_key: asReyBeamObjectKey('key-durable-1'),
    envelope_digest: asReyBeamEnvelopeDigest(DIGEST_HEX),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(100n, 'USD'),
      memo: 'wave1-durable-fixture',
    }),
    recipient_authority: Object.freeze({
      recipient_ref: 'recipient-durable',
      authority_digest: 'auth-digest-durable',
    }),
    lifetime_deadline: asUtcInstant('2027-01-01T00:00:00.000Z'),
  });
}

function sampleReceipt(overrides: Partial<ScopedReceipt> = {}): ScopedReceipt {
  return {
    receipt_id: 'rcpt-durable-1',
    object_key: 'key-durable-1',
    envelope_digest: DIGEST_HEX,
    issuer_identity: 'issuer:durable',
    authorized_scope: 'LOCAL_QUEUED',
    issuer_sequence: '1',
    observation_time: OBS,
    time_quality: 'NTP_SYNCED',
    retention_terms: { policy_id: 'reybeam/wave1', min_retention_until: null },
    result_or_evidence_reference: { kind: 'none' },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:durable',
      signature: 'sig:durable',
    },
    ...overrides,
  };
}

function assertPortBundle(ports: ReyBeamDurablePorts): void {
  const _dedup: DedupIndex = ports.dedup;
  const _inbox: InboxStore = ports.inbox;
  const _outbox: OutboxStore = ports.outbox;
  const _pending: PendingReceiptStore = ports.pendingReceipts;
  const _quarantine: QuarantineStore = ports.quarantine;
  assert.equal(typeof _dedup.tryRecord, 'function');
  assert.equal(typeof _inbox.put, 'function');
  assert.equal(typeof _outbox.put, 'function');
  assert.equal(typeof _pending.put, 'function');
  assert.equal(typeof _quarantine.record, 'function');
}

describe('ReyBeam durable ports (Wave 1)', () => {
  it('in-memory fakes satisfy every durable port interface', () => {
    const stores = createInMemoryReyBeamDurableStores();
    assertPortBundle(asReyBeamDurablePorts(stores));
  });

  it('round-trips inbox and outbox put/get on the in-memory fakes', async () => {
    const { dedup, inbox, outbox, pendingReceipts, quarantine } =
      createInMemoryReyBeamDurableStores();
    const object = sampleObject();

    const dedupResult = await dedup.tryRecord({
      object_key: object.object_key,
      envelope_digest: object.envelope_digest,
      first_seen_at: OBS,
    });
    assert.equal(dedupResult, 'recorded');
    assert.equal(await dedup.has(object.object_key, object.envelope_digest), true);

    await inbox.put({ object, recorded_at: OBS });
    const inboxRoundTrip = await inbox.get(object.object_key, object.envelope_digest);
    assert.ok(inboxRoundTrip);
    assert.equal(inboxRoundTrip.object.object_id, object.object_id);
    assert.equal(inboxRoundTrip.recorded_at, OBS);

    const attempt = createTransportAttempt(object, {
      attempt_id: asReyBeamAttemptId('attempt-durable-1'),
      ingress_domain: asReyBeamDomain('origin.mesh'),
      egress_domain: asReyBeamDomain('relay.mesh'),
      selected_profile: asReyBeamTransportProfile('store-and-forward-v0'),
      fragment_progress: { fragments_total: 2, fragments_delivered: 1 },
      durable_handoff_state: { kind: 'queued', holder_domain: asReyBeamDomain('relay.mesh') },
      retries: { count: 0 },
    });

    await outbox.put({
      object,
      transport_attempt: attempt,
      enqueued_at: OBS,
    });
    const outboxRoundTrip = await outbox.get(object.object_key, object.envelope_digest);
    assert.ok(outboxRoundTrip);
    assert.equal(outboxRoundTrip.transport_attempt?.attempt_id, attempt.attempt_id);

    const receipt = sampleReceipt();
    await pendingReceipts.put(receipt);
    assert.deepEqual(await pendingReceipts.get(receipt.receipt_id), receipt);
    assert.equal((await pendingReceipts.listByObjectKey(receipt.object_key)).length, 1);

    await quarantine.record({
      quarantine_id: 'q-1',
      object_key: object.object_key,
      envelope_digest: object.envelope_digest,
      reason_code: 'STRUCTURE_INVALID',
      detail: 'fixture quarantine',
      retryable: false,
      quarantined_at: OBS,
      object,
      receipt: null,
      transport_attempt: attempt,
    });
    const quarantined = await quarantine.get('q-1');
    assert.ok(quarantined);
    assert.equal(quarantined.reason_code, 'STRUCTURE_INVALID');
  });
});