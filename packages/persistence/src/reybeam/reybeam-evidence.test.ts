import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  ReyBeamDurableEventRecorder,
  REYBEAM_DURABLE_EVENT_KINDS,
  type ScopedReceipt,
} from '@solstice/reybeam';

import { createReyBeamEvidenceVaultPort } from './evidence-vault-port.ts';

const NOW = asUtcInstant('2026-12-14T16:00:00.000Z');

describe('ReyBeam Evidence Vault binding', () => {
  it('produces one hash-chained record per durable event and verifies the chain', () => {
    const clock = new FrozenClock(NOW);
    const vault = new EvidenceVault(clock);
    const recorder = new ReyBeamDurableEventRecorder(createReyBeamEvidenceVaultPort(vault));

    const objectId = asReyBeamObjectId('obj_chain_1');
    const objectKey = asReyBeamObjectKey('key_chain_1');
    const digest = asReyBeamEnvelopeDigest('c'.repeat(64));

    recorder.recordObjectAccepted({
      object_id: objectId,
      object_key: objectKey,
      envelope_digest: digest,
      conversation_id: 'conv_chain',
      observed_at: NOW,
    });
    recorder.recordObjectQuarantined({
      object_id: objectId,
      object_key: objectKey,
      envelope_digest: digest,
      refusal_code: 'CONTENT_LENGTH_MISMATCH',
      refusal_detail: 'length mismatch',
      observed_at: NOW,
    });
    recorder.recordObjectExpired({
      object_id: objectId,
      object_key: objectKey,
      envelope_digest: digest,
      expired_at: NOW,
      lifetime_deadline: asUtcInstant('2026-12-14T15:30:00.000Z'),
      observed_at: NOW,
    });
    recorder.recordReceiptIssued({
      object_id: objectId,
      object_key: objectKey,
      envelope_digest: digest,
      observed_at: NOW,
      receipt: Object.freeze({
        receipt_id: 'rcpt_chain',
        object_key: objectKey,
        envelope_digest: digest,
        issuer_identity: 'relay.edge',
        authorized_scope: 'CLOUD_STORED',
        issuer_sequence: '2',
        observation_time: NOW,
        time_quality: 'NTP_SYNCED',
        retention_terms: Object.freeze({ policy_id: 'reybeam/wave1', min_retention_until: null }),
        result_or_evidence_reference: Object.freeze({ kind: 'none' as const }),
        authentication: Object.freeze({
          scheme: 'ED25519',
          public_key_id: 'pk_chain',
          signature: 'sig_chain',
        }),
      }),
    });

    assert.equal(vault.count(), 4);
    const kinds = vault.list().map((row) => row.kind);
    assert.deepEqual(kinds, [
      REYBEAM_DURABLE_EVENT_KINDS.OBJECT_ACCEPTED,
      REYBEAM_DURABLE_EVENT_KINDS.OBJECT_QUARANTINED,
      REYBEAM_DURABLE_EVENT_KINDS.OBJECT_EXPIRED,
      REYBEAM_DURABLE_EVENT_KINDS.RECEIPT_ISSUED,
    ]);

    const verified = vault.verifyChain();
    assert.equal(verified.ok, true);
    assert.equal(verified.length, 4);
    assert.equal(vault.list()[1]?.prevRecordSha256, vault.list()[0]?.recordSha256);
  });

  it('seals evidence when admission is refused or the object expires', () => {
    const clock = new FrozenClock(NOW);
    const vault = new EvidenceVault(clock);
    const recorder = new ReyBeamDurableEventRecorder(createReyBeamEvidenceVaultPort(vault));
    const objectId = asReyBeamObjectId('obj_refusal');
    const objectKey = asReyBeamObjectKey('key_refusal');
    const digest = asReyBeamEnvelopeDigest('d'.repeat(64));

    const quarantined = recorder.recordObjectQuarantined({
      object_id: objectId,
      object_key: objectKey,
      envelope_digest: digest,
      refusal_code: 'UNKNOWN_CRITICAL_FIELD',
      refusal_detail: 'unsupported field',
      observed_at: NOW,
    });
    const expired = recorder.recordObjectExpired({
      object_id: objectId,
      object_key: objectKey,
      envelope_digest: digest,
      expired_at: NOW,
      lifetime_deadline: asUtcInstant('2026-12-14T14:00:00.000Z'),
      observed_at: NOW,
    });

    assert.match(quarantined.evidence.evidenceId, /^[0-9a-f-]{36}$/i);
    assert.match(expired.evidence.evidenceId, /^[0-9a-f-]{36}$/i);
    assert.equal(vault.count(), 2);
    vault.verifyChain();
  });
});