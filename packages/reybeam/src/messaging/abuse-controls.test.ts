import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import type { ReyBeamDurableEvidencePort, ReyBeamDurableEvidenceRef, ReyBeamDurableEvidenceSealInput } from '../durable/evidence-port.ts';
import { REYBEAM_DURABLE_EVENT_KINDS } from '../durable/taxonomy.ts';
import { asReyBeamEnvelopeDigest, asReyBeamObjectId, asReyBeamObjectKey } from '../ids.ts';
import {
  blockSender,
  createApprovedSenderPolicy,
  createMessagingAbuseControlState,
  DEFAULT_MESSAGING_ABUSE_CONTROLS,
  evaluateMessagingDeliveryControls,
  recordAllowedMessagingDelivery,
  sealMessagingAbuseReport,
  type MessagingOpaqueDeliveryAttempt,
  type ParticipatingMessagingEndpoint,
} from './abuse-controls.ts';

const T0 = asUtcInstant('2026-12-17T09:00:00.000Z');
const RECIPIENT = 'hin:bob.offline.v0';
const SENDER = 'hin:alice.offline.v0';

const PARTICIPANT: ParticipatingMessagingEndpoint = Object.freeze({
  kind: 'reybeam_messaging_participant',
  participant_ref: RECIPIENT,
  messaging_consent: true,
});

const APPROVED = createApprovedSenderPolicy([SENDER]);

class CapturingEvidencePort implements ReyBeamDurableEvidencePort {
  readonly sealed: ReyBeamDurableEvidenceSealInput[] = [];

  seal(input: ReyBeamDurableEvidenceSealInput): ReyBeamDurableEvidenceRef {
    this.sealed.push(input);
    return Object.freeze({
      evidenceId: `ev_abuse_${this.sealed.length}`,
      kind: input.kind,
    });
  }
}

type PlaintextTrapAttempt = MessagingOpaqueDeliveryAttempt & {
  readonly assertNoPlaintextAccess: () => void;
};

function opaqueAttemptWithPlaintextTrap(sealedBytes: Uint8Array): PlaintextTrapAttempt {
  let reads = 0;
  const base: MessagingOpaqueDeliveryAttempt = Object.freeze({
    sender_ref: SENDER,
    recipient_ref: RECIPIENT,
    envelope_digest: asReyBeamEnvelopeDigest('b'.repeat(64)),
    sealed_ciphertext: sealedBytes,
  });
  return new Proxy(base, {
    get(target, prop, receiver) {
      if (prop === 'plaintext' || prop === 'bodyUtf8') {
        reads += 1;
        throw new Error('abuse controls must not decrypt or read message plaintext');
      }
      if (prop === 'assertNoPlaintextAccess') {
        return () => {
          assert.equal(reads, 0);
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  }) as PlaintextTrapAttempt;
}

describe('ReyBeam messaging abuse controls', () => {
  it('throttles a sender that exceeds the per-window rate limit', () => {
    const tight = Object.freeze({
      ...DEFAULT_MESSAGING_ABUSE_CONTROLS,
      max_deliveries_per_sender_per_window: 2,
      rate_window_ms: 60_000n,
      max_burst_deliveries_per_sender: 100,
    });
    let state = createMessagingAbuseControlState();
    const attempt = opaqueAttemptWithPlaintextTrap(new Uint8Array([1, 2, 3]));

    assert.equal(
      evaluateMessagingDeliveryControls(state, PARTICIPANT, APPROVED, attempt, T0, tight).disposition,
      'allow',
    );
    state = recordAllowedMessagingDelivery(state, RECIPIENT, SENDER, T0, tight);
    assert.equal(
      evaluateMessagingDeliveryControls(state, PARTICIPANT, APPROVED, attempt, T0, tight).disposition,
      'allow',
    );
    state = recordAllowedMessagingDelivery(state, RECIPIENT, SENDER, T0, tight);

    const throttled = evaluateMessagingDeliveryControls(state, PARTICIPANT, APPROVED, attempt, T0, tight);
    assert.equal(throttled.disposition, 'throttle');
    if (throttled.disposition === 'throttle') {
      assert.equal(throttled.reason, 'SENDER_RATE_LIMITED');
    }
  });

  it('throttles flood bursts in the short window', () => {
    const burst = Object.freeze({
      ...DEFAULT_MESSAGING_ABUSE_CONTROLS,
      max_burst_deliveries_per_sender: 2,
      flood_window_ms: 5_000n,
      max_deliveries_per_sender_per_window: 100,
    });
    let state = createMessagingAbuseControlState();
    const attempt = opaqueAttemptWithPlaintextTrap(new Uint8Array([4]));

    state = recordAllowedMessagingDelivery(state, RECIPIENT, SENDER, T0, burst);
    state = recordAllowedMessagingDelivery(state, RECIPIENT, SENDER, T0, burst);

    const throttled = evaluateMessagingDeliveryControls(state, PARTICIPANT, APPROVED, attempt, T0, burst);
    assert.equal(throttled.disposition, 'throttle');
    if (throttled.disposition === 'throttle') {
      assert.equal(throttled.reason, 'SENDER_FLOOD');
    }
  });

  it('denies delivery from a blocked sender', () => {
    const attempt = opaqueAttemptWithPlaintextTrap(new Uint8Array([9]));
    let state = blockSender(createMessagingAbuseControlState(), RECIPIENT, SENDER);

    const outcome = evaluateMessagingDeliveryControls(state, PARTICIPANT, APPROVED, attempt, T0);
    assert.equal(outcome.disposition, 'deny');
    if (outcome.disposition === 'deny') {
      assert.equal(outcome.reason, 'SENDER_BLOCKED');
    }
  });

  it('seals an evidence record when a participant files an abuse report', () => {
    const port = new CapturingEvidencePort();
    const outcome = sealMessagingAbuseReport(port, {
      sender_ref: SENDER,
      recipient_ref: RECIPIENT,
      envelope_digest: asReyBeamEnvelopeDigest('c'.repeat(64)),
      object_id: asReyBeamObjectId('obj_abuse_1'),
      object_key: asReyBeamObjectKey('key_abuse_1'),
      report_category: 'SPAM',
      observed_at: T0,
    });
    assert.equal(port.sealed.length, 1);
    assert.equal(outcome.evidence.kind, REYBEAM_DURABLE_EVENT_KINDS.MESSAGING_ABUSE_REPORTED);
    assert.equal(port.sealed[0]?.payload.report_category, 'SPAM');
    assert.equal(port.sealed[0]?.payload.sender_ref, SENDER);
  });

  it('operates without decrypting content', () => {
    const source = readFileSync(join(import.meta.dirname, 'abuse-controls.ts'), 'utf8');
    assert.equal(/decodeCose/.test(source), false);
    assert.equal(/bodyUtf8/.test(source), false);

    const state = createMessagingAbuseControlState();
    const first = opaqueAttemptWithPlaintextTrap(new Uint8Array([0xaa]));
    const second = opaqueAttemptWithPlaintextTrap(new Uint8Array([0xbb, 0xcc, 0xdd]));

    const firstOutcome = evaluateMessagingDeliveryControls(state, PARTICIPANT, APPROVED, first, T0);
    const secondOutcome = evaluateMessagingDeliveryControls(state, PARTICIPANT, APPROVED, second, T0);
    assert.deepEqual(firstOutcome, secondOutcome);
    first.assertNoPlaintextAccess();
    second.assertNoPlaintextAccess();
  });
});