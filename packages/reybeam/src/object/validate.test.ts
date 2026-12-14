import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { REYBEAM_APPLICATION_OBJECT_TYPE, REYBEAM_APPLICATION_OBJECT_VERSION } from './reybeam-object.ts';
import { parseReyBeamApplicationObject } from './validate.ts';

function wellFormedWire(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const sealedPayload = Buffer.from('hello-reybeam').toString('base64');
  return {
    version: REYBEAM_APPLICATION_OBJECT_VERSION,
    object_type: REYBEAM_APPLICATION_OBJECT_TYPE,
    object_id: 'rbobj:wave0:0001',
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
    conversation_id: 'conv:alice-bob-1',
    created_time: '2026-12-14T06:00:00Z',
    time_quality: 'UTC_SYNCHRONIZED',
    original_lifetime: {
      ttl_seconds: 86400,
      expires_at: '2026-12-15T06:00:00Z',
    },
    content_length: 13,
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
      authentication_digest: 'digest:simulation-only',
    },
    ...overrides,
  };
}

describe('parseReyBeamApplicationObject', () => {
  it('accepts a well-formed ReyBeam application object', () => {
    const parsed = parseReyBeamApplicationObject(wellFormedWire());
    assert.equal(parsed.ok, true);
    if (!parsed.ok) {
      return;
    }
    assert.equal(parsed.object.objectId, 'rbobj:wave0:0001');
    assert.equal(parsed.object.contentLength, 13);
    assert.equal(parsed.object.admissionCapability.status, 'LICENSE_REQUIRED');
    assert.equal(parsed.object.sealedPayload, Buffer.from('hello-reybeam').toString('base64'));
  });

  it('rejects a declared-length mismatch before materializing payload semantics', () => {
    const parsed = parseReyBeamApplicationObject(
      wellFormedWire({
        content_length: 99,
      }),
    );
    assert.equal(parsed.ok, false);
    if (parsed.ok) {
      return;
    }
    assert.equal(parsed.code, 'CONTENT_LENGTH_MISMATCH');
  });

  it('rejects an unknown critical field', () => {
    const parsed = parseReyBeamApplicationObject(
      wellFormedWire({
        surprise_critical_field: 'not-allowed',
      }),
    );
    assert.equal(parsed.ok, false);
    if (parsed.ok) {
      return;
    }
    assert.equal(parsed.code, 'UNKNOWN_CRITICAL_FIELD');
    assert.match(parsed.detail, /surprise_critical_field/);
  });
});