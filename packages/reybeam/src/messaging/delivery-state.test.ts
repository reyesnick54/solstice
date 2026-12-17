import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type { ReyBeamDurableEvidencePort, ReyBeamDurableEvidenceSealInput } from '../durable/evidence-port.ts';
import { REYBEAM_DURABLE_EVENT_KINDS } from '../durable/taxonomy.ts';
import { ReyBeamDurableEventRecorder } from '../durable/recorder.ts';
import {
  createInMemoryDurableAcceptPort,
  finalizeDurableAccept,
  stageDurableAccept,
} from '../durable/atomic-accept.ts';
import type { CommitGatedReceiptRegistry } from '../durable/receipt-issue.ts';
import {
  advanceMessagingDeliveredToMailbox,
  advanceMessagingDeliveryScope,
  emptyMessagingDeliveryState,
  receiptScopeForMessagingScope,
  type MessagingDeliveryScope,
  type MessagingReceiptBackedScope,
} from './delivery-state.ts';

const DIGEST = asReyBeamEnvelopeDigest('d'.repeat(64));
const ACCEPT_ID = 'accept:wave4-messaging';
const OBJECT_KEY = asReyBeamObjectKey('obj:wave4-messaging');
const OBJECT_ID = asReyBeamObjectId('obj-id-wave4');
const STAGED_AT = asUtcInstant('2026-03-15T10:00:00.000Z');
const COMMITTED_AT = asUtcInstant('2026-03-15T10:00:01.000Z');
const T0 = asUtcInstant('2026-03-15T10:00:02.000Z');

class CollectingEvidencePort implements ReyBeamDurableEvidencePort {
  readonly sealed: ReyBeamDurableEvidenceSealInput[] = [];
  private seq = 0;

  seal(input: ReyBeamDurableEvidenceSealInput) {
    this.sealed.push(input);
    this.seq += 1;
    return Object.freeze({ evidenceId: `ev_${this.seq}`, kind: input.kind });
  }
}

function messagingReceipt(
  messagingScope: MessagingReceiptBackedScope,
  receiptId: string,
  issuerIdentity: string,
  issuerSequence: string,
  observedAt: typeof T0 = T0,
): ScopedReceipt {
  return {
    receipt_id: receiptId,
    object_key: OBJECT_KEY,
    envelope_digest: DIGEST,
    issuer_identity: issuerIdentity,
    authorized_scope: receiptScopeForMessagingScope(messagingScope),
    issuer_sequence: issuerSequence,
    observation_time: observedAt,
    time_quality: 'NTP_SYNCED',
    retention_terms: { policy_id: 'reybeam/wave4', min_retention_until: null },
    result_or_evidence_reference: { kind: 'none' },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:test',
      signature: 'sig:test',
    },
  };
}

function commitFixtureAccept(port: ReturnType<typeof createInMemoryDurableAcceptPort>['port']) {
  assert.equal(
    stageDurableAccept(port, { accept_id: ACCEPT_ID, object_key: OBJECT_KEY, envelope_digest: DIGEST }, STAGED_AT)
      .ok,
    true,
  );
  assert.equal(finalizeDurableAccept(port, ACCEPT_ID, COMMITTED_AT).ok, true);
}

const RECEIPT_SCOPES: MessagingReceiptBackedScope[] = ['sent', 'stored', 'delivered', 'human_ack'];

describe('ReyBeam messaging delivery state', () => {
  it('advances delivered when the object lands in the recipient mailbox', () => {
    const { port } = createInMemoryDurableAcceptPort();
    commitFixtureAccept(port);
    const evidencePort = new CollectingEvidencePort();
    const recorder = new ReyBeamDurableEventRecorder(evidencePort);

    let state = emptyMessagingDeliveryState();
    let registry: CommitGatedReceiptRegistry | null = null;
    const scopes: MessagingDeliveryScope[] = ['sent', 'stored', 'delivered'];

    for (const [index, scope] of scopes.entries()) {
      const advanced: ReturnType<typeof advanceMessagingDeliveryScope> =
        scope === 'delivered'
          ? advanceMessagingDeliveredToMailbox(port, registry, state, {
              accept_id: ACCEPT_ID,
              object_id: OBJECT_ID,
              object_key: OBJECT_KEY,
              envelope_digest: DIGEST,
              receipt: messagingReceipt(
                scope,
                `rcpt-${scope}`,
                scope === 'delivered' ? 'issuer:recipient-mailbox' : 'issuer:relay',
                String(index + 1),
              ),
              observed_at: asUtcInstant(`2026-03-15T10:00:0${index + 2}.000Z`),
            },
            recorder)
          : advanceMessagingDeliveryScope(port, registry, state, {
              accept_id: ACCEPT_ID,
              object_id: OBJECT_ID,
              object_key: OBJECT_KEY,
              envelope_digest: DIGEST,
              messaging_scope: scope,
              receipt: messagingReceipt(
                scope as MessagingReceiptBackedScope,
                `rcpt-${scope}`,
                'issuer:relay',
                String(index + 1),
              ),
              observed_at: asUtcInstant(`2026-03-15T10:00:0${index + 2}.000Z`),
            },
            recorder);

      assert.equal(advanced.ok, true, scope);
      if (advanced.ok) {
        state = advanced.value.state;
        registry = advanced.value.registry;
        if (scope === 'delivered') {
          assert.equal(advanced.value.receipt?.authorized_scope, 'RECIPIENT_STORED');
          assert.equal(state.read_at, null);
          assert.equal(state.highest_scope, 'delivered');
        }
      }
    }

    assert.equal(state.highest_scope, 'delivered');
    assert.equal(state.delivered_at, asUtcInstant('2026-03-15T10:00:04.000Z'));
    assert.equal(state.read_at, null);
  });

  it('advances read only on explicit recipient acknowledgement', () => {
    const { port } = createInMemoryDurableAcceptPort();
    commitFixtureAccept(port);
    const evidencePort = new CollectingEvidencePort();
    const recorder = new ReyBeamDurableEventRecorder(evidencePort);

    let state = emptyMessagingDeliveryState();
    let registry: CommitGatedReceiptRegistry | null = null;

    for (const [index, scope] of (['sent', 'stored', 'delivered'] as const).entries()) {
      const result = advanceMessagingDeliveryScope(port, registry, state, {
        accept_id: ACCEPT_ID,
        object_id: OBJECT_ID,
        object_key: OBJECT_KEY,
        envelope_digest: DIGEST,
        messaging_scope: scope,
        receipt: messagingReceipt(
          scope,
          `rcpt-${scope}`,
          scope === 'delivered' ? 'issuer:recipient' : 'issuer:relay',
          String(index + 1),
        ),
        observed_at: asUtcInstant(`2026-03-15T11:00:0${index + 2}.000Z`),
      },
      recorder);
      assert.equal(result.ok, true);
      state = result.value!.state;
      registry = result.value!.registry;
    }

    const readAt = asUtcInstant('2026-03-15T11:00:05.000Z');
    const read = advanceMessagingDeliveryScope(port, registry, state, {
      accept_id: ACCEPT_ID,
      object_id: OBJECT_ID,
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      messaging_scope: 'read',
      observed_at: readAt,
    },
    recorder);
    assert.equal(read.ok, true);
    assert.equal(read.value!.receipt, null);
    assert.equal(read.value!.state.highest_scope, 'read');
    assert.equal(read.value!.state.read_at, readAt);
    assert.equal(read.value!.evidence?.kind, REYBEAM_DURABLE_EVENT_KINDS.MESSAGING_DELIVERY_ADVANCED);
  });

  it('keeps messaging scopes monotonic', () => {
    const { port } = createInMemoryDurableAcceptPort();
    commitFixtureAccept(port);
    const recorder = new ReyBeamDurableEventRecorder(new CollectingEvidencePort());

    let state = emptyMessagingDeliveryState();
    let registry: CommitGatedReceiptRegistry | null = null;

    const sent = advanceMessagingDeliveryScope(port, registry, state, {
      accept_id: ACCEPT_ID,
      object_id: OBJECT_ID,
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      messaging_scope: 'sent',
      receipt: messagingReceipt('sent', 'rcpt-sent', 'issuer:relay', '1'),
      observed_at: T0,
    },
    recorder);
    assert.equal(sent.ok, true);
    state = sent.value!.state;
    registry = sent.value!.registry;

    const regression = advanceMessagingDeliveryScope(port, registry, state, {
      accept_id: ACCEPT_ID,
      object_id: OBJECT_ID,
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      messaging_scope: 'sent',
      receipt: messagingReceipt('sent', 'rcpt-sent-2', 'issuer:relay', '2'),
      observed_at: T0,
    },
    recorder);
    assert.equal(regression.ok, false);
    if (!regression.ok) {
      assert.equal(regression.error.code, 'MESSAGING_SCOPE_REGRESSION');
    }
  });

  it('seals exactly one evidence entry per new scope advancement', () => {
    const { port } = createInMemoryDurableAcceptPort();
    commitFixtureAccept(port);
    const evidencePort = new CollectingEvidencePort();
    const recorder = new ReyBeamDurableEventRecorder(evidencePort);

    let state = emptyMessagingDeliveryState();
    let registry: CommitGatedReceiptRegistry | null = null;

    const steps: MessagingDeliveryScope[] = ['sent', 'stored', 'delivered', 'read', 'human_ack'];
    for (const [index, scope] of steps.entries()) {
      const input =
        scope === 'read'
          ? {
              accept_id: ACCEPT_ID,
              object_id: OBJECT_ID,
              object_key: OBJECT_KEY,
              envelope_digest: DIGEST,
              messaging_scope: scope,
              observed_at: asUtcInstant(`2026-03-15T12:00:0${index + 2}.000Z`),
            }
          : {
              accept_id: ACCEPT_ID,
              object_id: OBJECT_ID,
              object_key: OBJECT_KEY,
              envelope_digest: DIGEST,
              messaging_scope: scope,
              receipt: messagingReceipt(
                scope as MessagingReceiptBackedScope,
                `rcpt-ev-${scope}`,
                scope === 'delivered' || scope === 'human_ack' ? 'issuer:recipient' : 'issuer:relay',
                String(index + 1),
              ),
              observed_at: asUtcInstant(`2026-03-15T12:00:0${index + 2}.000Z`),
            };

      const advanced = advanceMessagingDeliveryScope(port, registry, state, input, recorder);
      assert.equal(advanced.ok, true, scope);
      state = advanced.value!.state;
      registry = advanced.value!.registry;
    }

    assert.equal(evidencePort.sealed.length, steps.length);
    for (const sealed of evidencePort.sealed) {
      assert.ok(
        sealed.kind === REYBEAM_DURABLE_EVENT_KINDS.RECEIPT_ISSUED ||
          sealed.kind === REYBEAM_DURABLE_EVENT_KINDS.MESSAGING_DELIVERY_ADVANCED,
      );
    }
  });

  it('refuses read when the durable accept is not committed', () => {
    const { port } = createInMemoryDurableAcceptPort();
    const recorder = new ReyBeamDurableEventRecorder(new CollectingEvidencePort());
    const deliveredState = Object.freeze({
      highest_scope: 'delivered' as const,
      delivered_at: T0,
      read_at: null,
    });

    const read = advanceMessagingDeliveryScope(
      port,
      null,
      deliveredState,
      {
        accept_id: ACCEPT_ID,
        object_id: OBJECT_ID,
        object_key: OBJECT_KEY,
        envelope_digest: DIGEST,
        messaging_scope: 'read',
        observed_at: asUtcInstant('2026-03-15T14:00:05.000Z'),
      },
      recorder,
    );
    assert.equal(read.ok, false);
    if (!read.ok) {
      assert.equal(read.error.code, 'OBJECT_NOT_COMMITTED');
    }
  });

  it('transport observation alone never produces read', () => {
    const { port } = createInMemoryDurableAcceptPort();
    commitFixtureAccept(port);
    const recorder = new ReyBeamDurableEventRecorder(new CollectingEvidencePort());

    let state = emptyMessagingDeliveryState();
    let registry: CommitGatedReceiptRegistry | null = null;

    for (const [index, scope] of (['sent', 'stored', 'delivered'] as const).entries()) {
      const result = advanceMessagingDeliveryScope(port, registry, state, {
        accept_id: ACCEPT_ID,
        object_id: OBJECT_ID,
        object_key: OBJECT_KEY,
        envelope_digest: DIGEST,
        messaging_scope: scope,
        receipt: messagingReceipt(
          scope,
          `rcpt-tr-${scope}`,
          scope === 'delivered' ? 'issuer:recipient' : 'issuer:relay',
          String(index + 1),
        ),
        observed_at: asUtcInstant(`2026-03-15T13:00:0${index + 2}.000Z`),
      },
      recorder);
      assert.equal(result.ok, true);
      state = result.value!.state;
      registry = result.value!.registry;
    }

    const transportRead = advanceMessagingDeliveryScope(port, registry, state, {
      accept_id: ACCEPT_ID,
      object_id: OBJECT_ID,
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      messaging_scope: 'read',
      transport_observation_only: true,
      observed_at: asUtcInstant('2026-03-15T13:00:05.000Z'),
    },
    recorder);
    assert.equal(transportRead.ok, false);
    if (!transportRead.ok) {
      assert.equal(transportRead.error.code, 'TRANSPORT_FORBIDDEN_MESSAGING_SCOPE');
    }

    const forgedReadReceipt = messagingReceipt('human_ack', 'rcpt-forged-read', 'issuer:relay', '9');
    const transportHumanAck = advanceMessagingDeliveryScope(port, registry, state, {
      accept_id: ACCEPT_ID,
      object_id: OBJECT_ID,
      object_key: OBJECT_KEY,
      envelope_digest: DIGEST,
      messaging_scope: 'human_ack',
      transport_observation_only: true,
      receipt: forgedReadReceipt,
      observed_at: asUtcInstant('2026-03-15T13:00:06.000Z'),
    },
    recorder);
    assert.equal(transportHumanAck.ok, false);
    if (!transportHumanAck.ok) {
      assert.equal(transportHumanAck.error.code, 'TRANSPORT_FORBIDDEN_MESSAGING_SCOPE');
    }
  });
});