import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '../../packages/domain/src/time.ts';
import {
  REYBEAM_APPLICATION_OBJECT_TYPE,
  REYBEAM_APPLICATION_OBJECT_VERSION,
  parseReyBeamApplicationObject,
} from '../../packages/reybeam/src/object/index.ts';
import {
  createPostgresReyBeamIdentityMailboxStore,
  deliverReyBeamIdentityMailbox,
  openPersistenceSession,
} from '../../packages/persistence/src/index.ts';
import { persistenceAvailable, preparePersistence } from './helpers.ts';

const describePersistence = persistenceAvailable() ? describe : describe.skip;
const NOW = asUtcInstant('2026-12-14T16:00:00.000Z');
const BOB = 'identity:bob';

function mailboxFixture(authentication_digest: string, object_id = 'rbobj:pg-mailbox-1') {
  const sealedPayload = Buffer.from('pg-mailbox').toString('base64');
  const parsed = parseReyBeamApplicationObject({
    version: REYBEAM_APPLICATION_OBJECT_VERSION,
    object_type: REYBEAM_APPLICATION_OBJECT_TYPE,
    object_id,
    origin_identity: {
      identity_ref: 'identity:alice',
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
    conversation_id: 'conv:pg-mailbox',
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
      authentication_digest,
    },
  });
  if (!parsed.ok) {
    throw new Error(parsed.detail);
  }
  return parsed.object;
}

describePersistence('ReyBeam Wave 4 identity mailbox (PostgreSQL)', () => {
  it('deduplicates inbound delivery across reconnect', async () => {
    const env = await preparePersistence();
    const session = openPersistenceSession(env);
    try {
      const pool = session.pools.customer;
      const clock = new FrozenClock(NOW);
      const object = mailboxFixture('digest:pg-mailbox-v1');

      const first = await deliverReyBeamIdentityMailbox(pool, {
        identity_ref: BOB,
        direction: 'inbound',
        object,
        clock,
        delivered_at: NOW,
      });
      assert.deepEqual(first, { kind: 'stored', direction: 'inbound' });

      const second = await deliverReyBeamIdentityMailbox(pool, {
        identity_ref: BOB,
        direction: 'inbound',
        object,
        clock,
        delivered_at: asUtcInstant('2026-12-14T17:00:00.000Z'),
      });
      assert.deepEqual(second, { kind: 'duplicate' });

      const store = createPostgresReyBeamIdentityMailboxStore(pool);
      const inbound = await store.listMessages(BOB, 'inbound');
      assert.equal(inbound.length, 1);
    } finally {
      await session.close();
    }
  });
});