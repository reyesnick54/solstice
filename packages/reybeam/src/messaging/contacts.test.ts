import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../receipt/scoped-receipt.ts';
import {
  asReyBeamIdentityRef,
  createContactConsentPolicy,
  createReyBeamContactBook,
  evaluateInboundConsentGate,
  type ReyBeamInboundMessage,
} from './contacts.ts';

const NOW = asUtcInstant('2026-12-17T09:00:00Z');

const BOB = asReyBeamIdentityRef('hin:bob.offline.v0');
const ALICE = asReyBeamIdentityRef('hin:alice.offline.v0');
const STRANGER = asReyBeamIdentityRef('hin:stranger.offline.v0');

function inbound(
  overrides: Partial<ReyBeamInboundMessage> &
    Pick<ReyBeamInboundMessage, 'messageId' | 'senderRef' | 'kind'>,
): ReyBeamInboundMessage {
  return Object.freeze({
    recipientRef: BOB,
    receivedAt: NOW,
    ...overrides,
  });
}

describe('ReyBeam contacts and approved-sender consent gate', () => {
  it('delivers a message from an approved messaging sender', () => {
    const policy = createContactConsentPolicy({
      messagingApproved: [ALICE],
    });
    const outcome = evaluateInboundConsentGate(
      policy,
      inbound({
        messageId: 'msg-1',
        senderRef: ALICE,
        kind: 'MESSAGE',
      }),
    );
    assert.equal(outcome.disposition, 'delivered');

    const book = createReyBeamContactBook({
      ownerIdentityRef: BOB,
      initialPolicy: { messagingApproved: [ALICE] },
    });
    const ingested = book.ingestInbound(
      inbound({
        messageId: 'msg-1',
        senderRef: ALICE,
        kind: 'MESSAGE',
      }),
    );
    assert.equal(ingested.disposition, 'delivered');
    assert.equal(book.snapshot().delivered.length, 1);
    assert.equal(book.snapshot().held.length, 0);
  });

  it('holds a message from an unapproved sender pending acceptance', () => {
    const book = createReyBeamContactBook({ ownerIdentityRef: BOB });
    const outcome = book.ingestInbound(
      inbound({
        messageId: 'msg-held',
        senderRef: STRANGER,
        kind: 'MESSAGE',
      }),
    );
    assert.equal(outcome.disposition, 'held_pending_acceptance');
    if (outcome.disposition !== 'held_pending_acceptance') {
      return;
    }
    assert.equal(outcome.reason, 'SENDER_NOT_APPROVED_FOR_MESSAGING');
    const snap = book.snapshot();
    assert.equal(snap.delivered.length, 0);
    assert.equal(snap.held.length, 1);
    assert.equal(snap.held[0]?.messageId, 'msg-held');
  });

  it('refuses a money request from an unapproved sender outright', () => {
    const book = createReyBeamContactBook({
      ownerIdentityRef: BOB,
      initialPolicy: { messagingApproved: [STRANGER] },
    });
    const outcome = book.ingestInbound(
      inbound({
        messageId: 'money-req-1',
        senderRef: STRANGER,
        kind: 'MONEY_REQUEST',
      }),
    );
    assert.equal(outcome.disposition, 'refused');
    if (outcome.disposition !== 'refused') {
      return;
    }
    assert.equal(outcome.reason, 'SENDER_NOT_APPROVED_FOR_MONEY_REQUEST');
    const snap = book.snapshot();
    assert.equal(snap.delivered.length, 0);
    assert.equal(snap.held.length, 0);
  });

  it('releases queued messages when a held sender is approved for messaging', () => {
    const book = createReyBeamContactBook({ ownerIdentityRef: BOB });
    const held = book.ingestInbound(
      inbound({
        messageId: 'msg-queue-1',
        senderRef: STRANGER,
        kind: 'MESSAGE',
      }),
    );
    assert.equal(held.disposition, 'held_pending_acceptance');
    assert.equal(book.snapshot().held.length, 1);

    const release = book.approveHeldSender(STRANGER);
    assert.equal(release.released.length, 1);
    assert.equal(release.released[0]?.messageId, 'msg-queue-1');

    const snap = book.snapshot();
    assert.equal(snap.held.length, 0);
    assert.equal(snap.delivered.length, 1);
    assert.equal(snap.delivered[0]?.messageId, 'msg-queue-1');
    assert.equal(snap.policy.messagingApproved.has(STRANGER), true);
  });
});