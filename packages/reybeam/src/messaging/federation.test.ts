import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { sha256Hex } from '@solstice/security';

import {
  COSE_ALG_A256GCM,
  REYBEAM_COSE_PROFILE,
  buildReyBeamProtectedHeaders,
  encodeCoseEncrypt0,
} from '../codec/cose-profile.ts';
import { REYBEAM_APPLICATION_OBJECT_TYPE, REYBEAM_APPLICATION_OBJECT_VERSION } from '../object/reybeam-object.ts';
import { parseReyBeamApplicationObject } from '../object/validate.ts';
import { createRelayDelegation } from '../transport/relay-delegation.ts';
import {
  SimSovereignCellFederation,
  asSovereignCellId,
  controlPlaneSnapshotHasForbiddenContent,
  createFederatedMessageEnvelope,
  createSovereignCellConfig,
} from './federation.ts';

const NOW = asUtcInstant('2026-12-17T09:00:00Z');

function coseSealedPayloadBase64(plaintextUtf8: string): { sealed: string; byteLength: number; hash: string } {
  const protectedHeaders = buildReyBeamProtectedHeaders(
    REYBEAM_COSE_PROFILE,
    'encrypt',
    COSE_ALG_A256GCM,
  );
  const ciphertext = new TextEncoder().encode(plaintextUtf8);
  const coseBytes = encodeCoseEncrypt0({
    protectedHeaders,
    unprotectedHeaders: new Map(),
    ciphertext,
  });
  const sealed = Buffer.from(coseBytes).toString('base64');
  return {
    sealed,
    byteLength: coseBytes.byteLength,
    hash: `sha256:${sha256Hex(Buffer.from(coseBytes))}`,
  };
}

function messagingObject(overrides: { object_id?: string; plaintext?: string } = {}) {
  const plaintext = overrides.plaintext ?? 'e2e-reybeam-message-body';
  const { sealed, byteLength, hash } = coseSealedPayloadBase64(plaintext);
  const wire = {
    version: REYBEAM_APPLICATION_OBJECT_VERSION,
    object_type: REYBEAM_APPLICATION_OBJECT_TYPE,
    object_id: overrides.object_id ?? 'rbobj:federation:0001',
    origin_identity: {
      identity_ref: 'identity:alice',
      device_ref: 'device:alice-phone',
    },
    recipient_binding: {
      binding_kind: 'CONVERSATION',
      target_ref: 'conv:alice-bob',
    },
    mailbox_or_service: {
      service_ref: 'service:reybeam-cell-a',
      mailbox_ref: null,
    },
    conversation_id: 'conv:alice-bob',
    created_time: NOW,
    time_quality: 'UTC_SYNCHRONIZED',
    original_lifetime: {
      ttl_seconds: 86400,
      expires_at: '2026-12-18T09:00:00Z',
    },
    content_length: byteLength,
    sealed_payload_hash: hash,
    sealed_payload: sealed,
    authorized_service_class: 'OFFLINE_MESSAGING',
    admission_capability: {
      capability_id: 'reybeam.offline-messaging',
      status: 'LICENSE_REQUIRED',
    },
    protection_profile: {
      profile_id: 'reybeam.wave0.cose-encrypt0',
      content_encryption: 'SEALED_OPAQUE',
    },
    application_authentication: {
      scheme: 'HMAC_DIGEST',
      verifier_ref: 'verifier:device:alice-phone',
      digest_algorithm: 'SHA-256',
      authentication_digest: 'digest:simulation-only',
    },
  };
  const parsed = parseReyBeamApplicationObject(wire);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) {
    throw new Error('fixture object failed validation');
  }
  return parsed.object;
}

function openFederationUsEu() {
  return new SimSovereignCellFederation({
    cells: [
      {
        config: createSovereignCellConfig({
          cell_id: 'cell-us-1',
          jurisdiction_partition: 'US',
          data_residency_zone: 'us-east',
          approved_peer_cells: ['cell-us-2'],
        }),
        policy: {
          hold_allowed_labels: new Set(['GENERAL']),
          forward_allowed_labels: new Set(['GENERAL']),
        },
      },
      {
        config: createSovereignCellConfig({
          cell_id: 'cell-us-2',
          jurisdiction_partition: 'US',
          data_residency_zone: 'us-west',
          approved_peer_cells: ['cell-us-1'],
        }),
        policy: {
          hold_allowed_labels: new Set(['GENERAL']),
          forward_allowed_labels: new Set(['GENERAL']),
        },
      },
      {
        config: createSovereignCellConfig({
          cell_id: 'cell-eu-1',
          jurisdiction_partition: 'EU',
          data_residency_zone: 'eu-central',
          approved_peer_cells: [],
        }),
        policy: {
          hold_allowed_labels: new Set(['GENERAL', 'EU_RESIDENT']),
          forward_allowed_labels: new Set(['GENERAL', 'EU_RESIDENT']),
        },
      },
    ],
  });
}

describe('cross-cell message federation', () => {
  it('delivers between two connected cells in the same partition', () => {
    const federation = openFederationUsEu();
    const object = messagingObject({ object_id: 'rbobj:deliver:1' });
    const envelope = createFederatedMessageEnvelope({
      application_object: object,
      data_residency_label: 'GENERAL',
      source_cell_id: 'cell-us-1',
      target_cell_id: 'cell-us-2',
      source_partition: 'US',
      target_partition: 'US',
      delegation: createRelayDelegation({ max_hops: 4, issued_at: NOW, allowed_partitions: ['US'] }),
    });

    const outcome = federation.forward(asSovereignCellId('cell-us-1'), envelope, NOW);
    assert.equal(outcome.kind, 'delivered');
    if (outcome.kind !== 'delivered') {
      return;
    }
    assert.equal(outcome.to_cell, asSovereignCellId('cell-us-2'));
    assert.equal(federation.peekInbox(asSovereignCellId('cell-us-2')).length, 1);
    assert.equal(federation.peekInbox(asSovereignCellId('cell-us-2'))[0]!.application_object.objectId, object.objectId);
  });

  it('never places raw message content on the global control plane', () => {
    const federation = openFederationUsEu();
    const secretPlaintext = 'super-secret-chat-text-that-must-not-leak';
    const object = messagingObject({ object_id: 'rbobj:plane:1', plaintext: secretPlaintext });
    const envelope = createFederatedMessageEnvelope({
      application_object: object,
      data_residency_label: 'GENERAL',
      source_cell_id: 'cell-us-1',
      target_cell_id: 'cell-us-2',
      source_partition: 'US',
      target_partition: 'US',
      delegation: createRelayDelegation({ max_hops: 4, issued_at: NOW, allowed_partitions: ['US'] }),
    });

    federation.forward(asSovereignCellId('cell-us-1'), envelope, NOW);

    const planeJson = JSON.stringify(federation.controlPlane);
    assert.equal(planeJson.includes(secretPlaintext), false);
    assert.equal(planeJson.includes(object.sealedPayload), false);
    assert.equal(controlPlaneSnapshotHasForbiddenContent(federation.controlPlane).length, 0);
    for (const record of federation.controlPlane.records) {
      assert.equal(record.envelope_digest_ref, object.sealedPayloadHash);
      assert.equal(record.message_object_id, object.objectId);
    }
  });

  it('enforces a residency rule that forbids holding an object at the target cell', () => {
    const federation = new SimSovereignCellFederation({
      cells: [
        {
          config: createSovereignCellConfig({
            cell_id: 'cell-us-1',
            jurisdiction_partition: 'US',
            data_residency_zone: 'us-east',
            approved_peer_cells: ['cell-us-hold-restricted'],
          }),
          policy: {
            hold_allowed_labels: new Set(['GENERAL']),
            forward_allowed_labels: new Set(['GENERAL', 'RESTRICTED_HOLD']),
          },
        },
        {
          config: createSovereignCellConfig({
            cell_id: 'cell-us-hold-restricted',
            jurisdiction_partition: 'US',
            data_residency_zone: 'us-west',
            approved_peer_cells: ['cell-us-1'],
          }),
          policy: {
            hold_allowed_labels: new Set(['EU_RESIDENT']),
            forward_allowed_labels: new Set(['GENERAL', 'RESTRICTED_HOLD']),
          },
        },
      ],
    });

    const object = messagingObject({ object_id: 'rbobj:residency:1' });
    const envelope = createFederatedMessageEnvelope({
      application_object: object,
      data_residency_label: 'RESTRICTED_HOLD',
      source_cell_id: 'cell-us-1',
      target_cell_id: 'cell-us-hold-restricted',
      source_partition: 'US',
      target_partition: 'US',
      delegation: createRelayDelegation({ max_hops: 4, issued_at: NOW, allowed_partitions: ['US'] }),
    });

    const outcome = federation.forward(asSovereignCellId('cell-us-1'), envelope, NOW);
    assert.equal(outcome.kind, 'non_delivered');
    if (outcome.kind !== 'non_delivered') {
      return;
    }
    assert.equal(outcome.reason, 'RESIDENCY_HOLD_FORBIDDEN');
    assert.equal(federation.peekInbox(asSovereignCellId('cell-us-hold-restricted')).length, 0);
  });

  it('queues across an international partition and never reports delivered', () => {
    const federation = openFederationUsEu();
    const object = messagingObject({ object_id: 'rbobj:partition:1' });
    const envelope = createFederatedMessageEnvelope({
      application_object: object,
      data_residency_label: 'GENERAL',
      source_cell_id: 'cell-us-1',
      target_cell_id: 'cell-eu-1',
      source_partition: 'US',
      target_partition: 'EU',
      delegation: createRelayDelegation({ max_hops: 4, issued_at: NOW, allowed_partitions: [] }),
    });

    const outcome = federation.forward(asSovereignCellId('cell-us-1'), envelope, NOW);
    assert.equal(outcome.kind, 'queued');
    if (outcome.kind !== 'queued') {
      return;
    }
    assert.equal(outcome.reason, 'INTERNATIONAL_PARTITION_QUEUED');
    assert.equal(federation.peekInbox(asSovereignCellId('cell-eu-1')).length, 0);
    assert.ok(
      federation.controlPlane.records.some(
        (record) => record.disposition_hint === 'queued' && record.target_partition === 'EU',
      ),
    );
  });
});