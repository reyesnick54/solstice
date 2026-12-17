import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import {
  REYBEAM_APPLICATION_OBJECT_TYPE,
  REYBEAM_APPLICATION_OBJECT_VERSION,
} from '../object/reybeam-object.ts';
import { parseReyBeamApplicationObject } from '../object/validate.ts';
import {
  createMutableIdentityMailbox,
  deliverToIdentityMailbox,
  listMailboxMessages,
} from './mailbox.ts';

const NOW = asUtcInstant('2026-12-14T16:00:00.000Z');
const LATER = asUtcInstant('2026-12-14T17:00:00.000Z');
const BOB = 'identity:bob';
const ALICE = 'identity:alice';

function messageObject(overrides: Record<string, unknown> = {}) {
  const sealedPayload = Buffer.from('mailbox-fixture').toString('base64');
  const parsed = parseReyBeamApplicationObject({
    version: REYBEAM_APPLICATION_OBJECT_VERSION,
    object_type: REYBEAM_APPLICATION_OBJECT_TYPE,
    object_id: 'rbobj:mailbox:0001',
    origin_identity: {
      identity_ref: ALICE,
      device_ref: 'device:alice-phone',
    },
    recipient_binding: {
      binding_kind: 'MAILBOX',
      target_ref: 'mailbox:bob-offline',
    },
    mailbox_or_service: {
      service_ref: 'service:reybeam-relay-sim',
      mailbox_ref: 'mailbox:bob-offline',
    },
    conversation_id: 'conv:alice-bob-1',
    created_time: '2026-12-14T06:00:00Z',
    time_quality: 'UTC_SYNCHRONIZED',
    original_lifetime: {
      ttl_seconds: 86_400,
      expires_at: '2026-12-15T06:00:00Z',
    },
    content_length: Buffer.from(sealedPayload, 'base64').length,
    sealed_payload_hash: 'sha256:7f8c9d0e1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c',
    sealed_payload: sealedPayload,
    authorized_service_class: 'OFFLINE_MESSAGING',
    admission_capability: {
      capability_id: 'reybeam.offline-messaging',
      status: 'LICENSE_REQUIRED',
    },
    protection_profile: {
      profile_id: 'reybeam.wave0.sealed-opaque',
      content_encryption: 'SEALED_OPAQUE',
    },
    application_authentication: {
      scheme: 'HMAC_DIGEST',
      verifier_ref: 'verifier:device:alice-phone',
      digest_algorithm: 'SHA-256',
      authentication_digest: 'digest:mailbox-fixture-v1',
    },
    ...overrides,
  });
  if (!parsed.ok) {
    throw new Error(parsed.detail);
  }
  return parsed.object;
}

describe('ReyBeam per-identity mailbox', () => {
  it('delivers idempotently on repeated contact without duplicating the stored object', () => {
    const mailbox = createMutableIdentityMailbox(BOB);
    const clock = new FrozenClock(NOW);
    const object = messageObject();

    const first = deliverToIdentityMailbox(mailbox, {
      identity_ref: BOB,
      direction: 'inbound',
      object,
      clock,
      delivered_at: NOW,
    });
    assert.deepEqual(first, { kind: 'stored', direction: 'inbound' });
    assert.equal(listMailboxMessages(mailbox, 'inbound').length, 1);

    const second = deliverToIdentityMailbox(mailbox, {
      identity_ref: BOB,
      direction: 'inbound',
      object,
      clock,
      delivered_at: LATER,
    });
    assert.deepEqual(second, { kind: 'duplicate' });
    assert.equal(listMailboxMessages(mailbox, 'inbound').length, 1);
  });

  it('drops an expired object without storing it', () => {
    const mailbox = createMutableIdentityMailbox(BOB);
    const expired = messageObject({
      original_lifetime: {
        ttl_seconds: 60,
        expires_at: '2026-12-14T10:00:00Z',
      },
    });
    const clock = new FrozenClock(asUtcInstant('2026-12-14T11:00:00Z'));

    const outcome = deliverToIdentityMailbox(mailbox, {
      identity_ref: BOB,
      direction: 'inbound',
      object: expired,
      clock,
      delivered_at: clock.now(),
    });
    assert.deepEqual(outcome, { kind: 'dropped_expired' });
    assert.equal(listMailboxMessages(mailbox, 'inbound').length, 0);
  });

  it('keeps inbound and outbound messages distinguishable', () => {
    const mailbox = createMutableIdentityMailbox(BOB);
    const clock = new FrozenClock(NOW);
    const inboundObject = messageObject({ object_id: 'rbobj:mailbox:inbound' });
    const outboundObject = messageObject({
      object_id: 'rbobj:mailbox:outbound',
      origin_identity: {
        identity_ref: BOB,
        device_ref: 'device:bob-phone',
      },
      application_authentication: {
        scheme: 'HMAC_DIGEST',
        verifier_ref: 'verifier:device:bob-phone',
        digest_algorithm: 'SHA-256',
        authentication_digest: 'digest:mailbox-outbound-v1',
      },
    });

    assert.deepEqual(
      deliverToIdentityMailbox(mailbox, {
        identity_ref: BOB,
        direction: 'inbound',
        object: inboundObject,
        clock,
        delivered_at: NOW,
      }),
      { kind: 'stored', direction: 'inbound' },
    );
    assert.deepEqual(
      deliverToIdentityMailbox(mailbox, {
        identity_ref: BOB,
        direction: 'outbound',
        object: outboundObject,
        clock,
        delivered_at: LATER,
      }),
      { kind: 'stored', direction: 'outbound' },
    );

    const inbound = listMailboxMessages(mailbox, 'inbound');
    const outbound = listMailboxMessages(mailbox, 'outbound');
    assert.equal(inbound.length, 1);
    assert.equal(outbound.length, 1);
    assert.equal(inbound[0]?.direction, 'inbound');
    assert.equal(outbound[0]?.direction, 'outbound');
    assert.equal(inbound[0]?.object.objectId, 'rbobj:mailbox:inbound');
    assert.equal(outbound[0]?.object.objectId, 'rbobj:mailbox:outbound');
  });
});