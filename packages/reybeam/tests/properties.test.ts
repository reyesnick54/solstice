import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import { createImmutableApplicationObject } from '../src/application/application-object.ts';
import {
  allReyBeamWave1InvariantsHeld,
  checkReyBeamWave1Invariants,
  ReyBeamDurableStore,
  observeTransportPatch,
} from '../src/durable/index.ts';
import {
  asReyBeamAttemptId,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  asReyBeamTransportProfile,
} from '../src/ids.ts';
import type { ScopedReceipt } from '../src/receipt/scoped-receipt.ts';
import { createTransportAttempt } from '../src/transport/transport-attempt.ts';
import {
  ReyBeamFaultSimulator,
  createSeededRng,
  simulateMessageBatch,
  type ReyBeamSimulatedMessage,
} from '../src/testing/fault-sim.ts';

const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const NOW = asUtcInstant('2026-12-14T12:00:00.000Z');
const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');

function fixtureObject(
  suffix: string,
  digest: string = DIGEST_A,
  deadline: string = DEADLINE,
) {
  return createImmutableApplicationObject({
    object_id: asReyBeamObjectId(`obj-${suffix}`),
    object_key: asReyBeamObjectKey(`key-${suffix}`),
    envelope_digest: asReyBeamEnvelopeDigest(digest),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(42_00n, 'USD'),
      memo: `fixture-${suffix}`,
    }),
    recipient_authority: Object.freeze({
      recipient_ref: `recipient-${suffix}`,
      authority_digest: `auth-${suffix}`,
    }),
    lifetime_deadline: asUtcInstant(deadline),
  });
}

function transportReceipt(objectKey: string, digest: string, receiptId: string): ScopedReceipt {
  return Object.freeze({
    receipt_id: receiptId,
    object_key: objectKey,
    envelope_digest: digest,
    issuer_identity: 'issuer:relay-sim',
    authorized_scope: 'RELAY_STORED',
    issuer_sequence: '1',
    observation_time: NOW,
    time_quality: 'NTP_SYNCED',
    retention_terms: { policy_id: 'reybeam/wave1', min_retention_until: null },
    result_or_evidence_reference: { kind: 'none' },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:sim',
      signature: 'sig:sim',
    },
  });
}

function buildScenarioMessages(seed: number): ReyBeamSimulatedMessage[] {
  const rng = createSeededRng(seed);
  const primary = fixtureObject('primary');
  const siblingConflict = createImmutableApplicationObject({
    object_id: asReyBeamObjectId('obj-conflict-alt'),
    object_key: primary.object_key,
    envelope_digest: asReyBeamEnvelopeDigest(DIGEST_B),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(1_00n, 'USD'),
      memo: 'conflict-variant',
    }),
    recipient_authority: Object.freeze({
      recipient_ref: 'recipient-conflict',
      authority_digest: 'auth-conflict',
    }),
    lifetime_deadline: DEADLINE,
  });
  const attempt = createTransportAttempt(primary, {
    attempt_id: asReyBeamAttemptId('attempt-sim'),
    ingress_domain: asReyBeamDomain('origin.sim'),
    egress_domain: asReyBeamDomain('relay.sim'),
    selected_profile: asReyBeamTransportProfile('store-and-forward-v1'),
    fragment_progress: { fragments_total: 2, fragments_delivered: 0 },
    durable_handoff_state: { kind: 'none' },
    retries: { count: 0 },
  });

  const messages: ReyBeamSimulatedMessage[] = [
    {
      message_id: 'm-admit',
      at: NOW,
      mutation: { kind: 'ADMIT_INBOX', input: { object: primary, admitted_at: NOW } },
    },
    {
      message_id: 'm-receipt',
      at: NOW,
      mutation: { kind: 'STORE_RECEIPT', receipt: transportReceipt(primary.object_key, DIGEST_A, 'rcpt-1') },
    },
    {
      message_id: 'm-bind',
      at: NOW,
      mutation: { kind: 'BIND_TRANSPORT', attempt },
    },
    {
      message_id: 'm-apply',
      at: NOW,
      mutation: { kind: 'APPLY_OBJECT', object_id: primary.object_id, at: NOW },
    },
    {
      message_id: 'm-conflict',
      at: NOW,
      mutation: { kind: 'ADMIT_INBOX', input: { object: siblingConflict, admitted_at: NOW } },
    },
    {
      message_id: 'm-tombstone',
      at: NOW,
      mutation: { kind: 'TOMBSTONE', object_id: primary.object_id, at: NOW },
    },
  ];

  if ((rng() & 1) === 1) {
    messages.push({
      message_id: 'm-reapply',
      at: NOW,
      mutation: { kind: 'APPLY_OBJECT', object_id: primary.object_id, at: NOW },
    });
  }
  return messages;
}

describe('ReyBeam Wave 1 property suite (seeded fault simulator)', () => {
  it('holds invariants on a deterministic golden schedule without faults', () => {
    const messages = buildScenarioMessages(1);
    const run = simulateMessageBatch(messages, {
      seed: 101,
      dropProbability: 0,
      delayProbability: 0,
      duplicateProbability: 0,
      reorderWindow: 1,
      crashSchedule: ['NONE'],
    });
    assert.equal(run.invariantsHeld, true);

    const snapshot = new ReyBeamDurableStore().exportSnapshot();
    void snapshot;
    const sim = new ReyBeamFaultSimulator({
      seed: 101,
      dropProbability: 0,
      delayProbability: 0,
      duplicateProbability: 0,
      reorderWindow: 1,
      crashSchedule: ['NONE'],
    });
    sim.runUntilIdle(messages);
    const results = checkReyBeamWave1Invariants(sim.store.exportSnapshot());
    assert.equal(allReyBeamWave1InvariantsHeld(results), true, JSON.stringify(results));

    const primary = fixtureObject('primary');
    const row = sim.store.getObjectState(primary.object_id)!;
    assert.equal(row.apply_count, 1);
    assert.equal(row.lifecycle, 'tombstoned');
    assert.equal(sim.store.exportSnapshot().receipts_by_id.size, 1);
    assert.ok(sim.store.exportSnapshot().inbox_by_object_key.has(primary.object_key));
  });

  it('never resurrects a tombstoned object after a conflicting admit attempt', () => {
    const messages = buildScenarioMessages(2);
    const sim = new ReyBeamFaultSimulator({
      seed: 202,
      dropProbability: 0,
      delayProbability: 0,
      duplicateProbability: 0,
      reorderWindow: 2,
      crashSchedule: ['NONE'],
    });
    sim.runUntilIdle(messages);
    const primary = fixtureObject('primary');
    const admitTombstoned = sim.store.mutate(
      { kind: 'ADMIT_INBOX', input: { object: primary, admitted_at: NOW } },
      NOW,
    );
    assert.equal(admitTombstoned.ok, false);
    if (!admitTombstoned.ok) {
      assert.equal(admitTombstoned.code, 'OBJECT_TOMBSTONED');
    }
    const row = sim.store.getObjectState(primary.object_id)!;
    assert.equal(row.lifecycle, 'tombstoned');
  });

  it('never auto-applies a conflicting object_key binding', () => {
    const messages = buildScenarioMessages(3);
    const run = simulateMessageBatch(messages, {
      seed: 303,
      dropProbability: 0,
      delayProbability: 0,
      duplicateProbability: 0,
      reorderWindow: 1,
      crashSchedule: ['NONE'],
    });
    assert.equal(run.invariantsHeld, true);
    const conflictRow = [...new ReyBeamFaultSimulator().store.exportSnapshot().objects_by_id.values()];
    void conflictRow;
    const sim = new ReyBeamFaultSimulator({
      seed: 303,
      crashSchedule: ['NONE'],
      dropProbability: 0,
      delayProbability: 0,
      duplicateProbability: 0,
      reorderWindow: 1,
    });
    sim.runUntilIdle(messages);
    const conflict = sim.store.getObjectState(asReyBeamObjectId('obj-conflict-alt'));
    assert.equal(conflict?.lifecycle, 'conflict');
    assert.equal(conflict?.apply_count, 0);
    const conflictApply = sim.store.mutate(
      { kind: 'APPLY_OBJECT', object_id: asReyBeamObjectId('obj-conflict-alt'), at: NOW },
      NOW,
    );
    assert.equal(conflictApply.ok, false);
  });

  it('rejects transport attempts to widen expiry', () => {
    const store = new ReyBeamDurableStore();
    const primary = fixtureObject('expiry');
    store.mutate({ kind: 'ADMIT_INBOX', input: { object: primary, admitted_at: NOW } }, NOW);
    const attempt = createTransportAttempt(primary, {
      attempt_id: asReyBeamAttemptId('attempt-expiry'),
      ingress_domain: asReyBeamDomain('origin.sim'),
      egress_domain: asReyBeamDomain('relay.sim'),
      selected_profile: asReyBeamTransportProfile('low-power-v1'),
      fragment_progress: { fragments_total: 1, fragments_delivered: 0 },
      durable_handoff_state: { kind: 'none' },
      retries: { count: 0 },
    });
    store.mutate({ kind: 'BIND_TRANSPORT', attempt }, NOW);
    const widened = observeTransportPatch(store, primary.object_id, {
      retries: { count: 1, last_outcome: 'retry' },
    }, NOW);
    assert.equal(widened.ok, true);
    const forged = {
      ...attempt,
      remaining_lifetime_bound: Object.freeze({ deadline: asUtcInstant('2099-01-01T00:00:00.000Z') }),
    };
    const reject = store.mutate({ kind: 'OBSERVE_TRANSIT', object_id: primary.object_id, attempt: forged }, NOW);
    assert.equal(reject.ok, false);
    const invariants = checkReyBeamWave1Invariants(store.exportSnapshot());
    assert.equal(allReyBeamWave1InvariantsHeld(invariants), true);
  });

  const CI_PROPERTY_SEEDS = [11, 29, 47, 83, 131, 197, 257, 311] as const;

  for (const seed of CI_PROPERTY_SEEDS) {
    it(`holds Wave 1 invariants under randomized fault schedule (seed=${seed})`, () => {
      const messages = buildScenarioMessages(seed);
      const run = simulateMessageBatch(messages, {
        seed,
        dropProbability: 1_800,
        delayProbability: 1_400,
        duplicateProbability: 2_000,
        reorderWindow: 5,
        crashSchedule: ['NONE', 'BEFORE_COMMIT', 'NONE', 'AFTER_COMMIT'],
        maxSteps: 512,
      });
      assert.equal(run.invariantsHeld, true, JSON.stringify(run));
      const sim = new ReyBeamFaultSimulator({ seed });
      sim.runUntilIdle(messages);
      const results = checkReyBeamWave1Invariants(sim.store.exportSnapshot());
      assert.equal(allReyBeamWave1InvariantsHeld(results), true, JSON.stringify(results));
    });
  }
});