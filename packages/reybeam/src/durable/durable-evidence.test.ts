import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type { ReyBeamDurableEvidencePort, ReyBeamDurableEvidenceRef, ReyBeamDurableEvidenceSealInput } from './evidence-port.ts';
import { ReyBeamDurableEventRecorder } from './recorder.ts';
import { REYBEAM_DURABLE_EVENT_KINDS } from './taxonomy.ts';

const NOW = asUtcInstant('2026-12-14T16:00:00.000Z');

class CountingEvidencePort implements ReyBeamDurableEvidencePort {
  readonly sealed: ReyBeamDurableEvidenceSealInput[] = [];
  private seq = 0;

  seal(input: ReyBeamDurableEvidenceSealInput): ReyBeamDurableEvidenceRef {
    this.sealed.push(input);
    this.seq += 1;
    return Object.freeze({
      evidenceId: `ev_reybeam_${this.seq}`,
      kind: input.kind,
    });
  }
}

describe('ReyBeam durable evidence recorder', () => {
  it('seals exactly one evidence entry per durable lifecycle event', () => {
    const port = new CountingEvidencePort();
    const recorder = new ReyBeamDurableEventRecorder(port);

    const objectId = asReyBeamObjectId('obj_accept_1');
    const objectKey = asReyBeamObjectKey('key_accept_1');
    const digest = asReyBeamEnvelopeDigest('a'.repeat(64));

    recorder.recordObjectAccepted({
      object_id: objectId,
      object_key: objectKey,
      envelope_digest: digest,
      conversation_id: 'conv_1',
      observed_at: NOW,
    });
    assert.equal(port.sealed.length, 1);
    assert.equal(port.sealed[0]?.kind, REYBEAM_DURABLE_EVENT_KINDS.OBJECT_ACCEPTED);

    recorder.recordObjectQuarantined({
      object_id: objectId,
      object_key: objectKey,
      envelope_digest: digest,
      refusal_code: 'UNSUPPORTED_VERSION',
      refusal_detail: 'version mismatch',
      observed_at: NOW,
    });
    assert.equal(port.sealed.length, 2);
    assert.equal(port.sealed[1]?.kind, REYBEAM_DURABLE_EVENT_KINDS.OBJECT_QUARANTINED);
    assert.equal(port.sealed[1]?.payload.admitted, false);

    recorder.recordObjectExpired({
      object_id: objectId,
      object_key: objectKey,
      envelope_digest: digest,
      expired_at: NOW,
      lifetime_deadline: asUtcInstant('2026-12-14T15:00:00.000Z'),
      observed_at: NOW,
    });
    assert.equal(port.sealed.length, 3);
    assert.equal(port.sealed[2]?.kind, REYBEAM_DURABLE_EVENT_KINDS.OBJECT_EXPIRED);

    recorder.recordReceiptIssued({
      object_id: objectId,
      object_key: objectKey,
      envelope_digest: digest,
      observed_at: NOW,
      receipt: Object.freeze({
        receipt_id: 'rcpt_1',
        object_key: objectKey,
        envelope_digest: digest,
        issuer_identity: 'issuer.mesh',
        authorized_scope: 'RELAY_STORED',
        issuer_sequence: '1',
        observation_time: NOW,
        time_quality: 'DEVICE_CLOCK',
        retention_terms: Object.freeze({ policy_id: 'reybeam/wave1', min_retention_until: null }),
        result_or_evidence_reference: Object.freeze({ kind: 'none' as const }),
        authentication: Object.freeze({
          scheme: 'ED25519',
          public_key_id: 'pk_1',
          signature: 'sig',
        }),
      }),
    });
    assert.equal(port.sealed.length, 4);
    assert.equal(port.sealed[3]?.kind, REYBEAM_DURABLE_EVENT_KINDS.RECEIPT_ISSUED);
  });

  it('returns a distinct evidence reference for each sealed event', () => {
    const port = new CountingEvidencePort();
    const recorder = new ReyBeamDurableEventRecorder(port);
    const ids = asReyBeamObjectId('obj_evidence_ids');
    const key = asReyBeamObjectKey('key_evidence_ids');
    const digest = asReyBeamEnvelopeDigest('b'.repeat(64));

    const accepted = recorder.recordObjectAccepted({
      object_id: ids,
      object_key: key,
      envelope_digest: digest,
      conversation_id: 'conv_ev',
      observed_at: NOW,
    });
    const quarantined = recorder.recordObjectQuarantined({
      object_id: ids,
      object_key: key,
      envelope_digest: digest,
      refusal_code: 'NOT_OBJECT',
      refusal_detail: 'invalid wire',
      observed_at: NOW,
    });
    assert.notEqual(accepted.evidence.evidenceId, quarantined.evidence.evidenceId);
    assert.equal(accepted.outcome.admitted, true);
    assert.equal(quarantined.outcome.admitted, false);
  });
});