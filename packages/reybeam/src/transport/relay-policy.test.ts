import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asReyBeamEnvelopeDigest } from '../ids.ts';
import { asReyBeamLocalNodeId } from '../durable/relational/records.ts';
import {
  evaluateRelayPolicy,
  participationGate,
  type NonParticipatingDevice,
  type ParticipatingReyBeamNode,
  type ReyBeamRelayFrame,
} from './relay-policy.ts';

const PARTICIPANT: ParticipatingReyBeamNode = Object.freeze({
  kind: 'reybeam_participant',
  local_node_id: asReyBeamLocalNodeId('node-relay-a'),
  relay_consent: true,
});

const NON_PARTICIPANT: NonParticipatingDevice = Object.freeze({
  kind: 'non_reybeam_device',
});

type PlaintextTrapPayload = ReyBeamRelayFrame['payload'] & {
  readonly assertNoPlaintextAccess: () => void;
};

function sealedPayloadWithPlaintextTrap(digest: string): PlaintextTrapPayload {
  let plaintextReads = 0;
  const base: ReyBeamRelayFrame['payload'] = {
    sealed_ciphertext: new Uint8Array([0xde, 0xad, 0xbe, 0xef]),
    envelope_digest: asReyBeamEnvelopeDigest(digest),
  };
  return new Proxy(base, {
    get(target, prop, receiver) {
      if (prop === 'plaintext') {
        plaintextReads += 1;
        throw new Error('relay must not decrypt or read payload plaintext');
      }
      if (prop === 'assertNoPlaintextAccess') {
        return () => {
          assert.equal(plaintextReads, 0);
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  }) as PlaintextTrapPayload;
}

function baseFrame(
  overrides: Partial<ReyBeamRelayFrame> & Pick<ReyBeamRelayFrame, 'delegation'>,
): ReyBeamRelayFrame {
  const payload =
    overrides.payload ??
    Object.freeze({
      sealed_ciphertext: new Uint8Array([1, 2, 3]),
      envelope_digest: asReyBeamEnvelopeDigest('digest-relay-fixture'),
    });
  return Object.freeze({
    frame_ref: overrides.frame_ref ?? 'frame-001',
    delegation: overrides.delegation,
    payload,
    carry_scope_ref: overrides.carry_scope_ref ?? 'carry-scope-wave2-fixture',
  });
}

describe('relay policy and participation gate', () => {
  it('forwards when the node participates, is authorized, and hops remain', () => {
    const inbound = baseFrame({ delegation: { hops_remaining: 2 } });
    const outcome = evaluateRelayPolicy(PARTICIPANT, inbound, {
      authorized: true,
      carry_scope_ref: inbound.carry_scope_ref,
    });
    assert.equal(outcome.disposition, 'forward');
    if (outcome.disposition !== 'forward') {
      return;
    }
    assert.equal(outcome.frame.delegation.hops_remaining, 1);
    assert.equal(outcome.frame.payload.envelope_digest, inbound.payload.envelope_digest);
    assert.deepEqual(outcome.frame.payload.sealed_ciphertext, inbound.payload.sealed_ciphertext);
    assert.equal(outcome.frame.carry_scope_ref, inbound.carry_scope_ref);
  });

  it('drops when the hop limit is exhausted', () => {
    const inbound = baseFrame({ delegation: { hops_remaining: 0 } });
    const outcome = evaluateRelayPolicy(PARTICIPANT, inbound, {
      authorized: true,
      carry_scope_ref: inbound.carry_scope_ref,
    });
    assert.deepEqual(outcome, { disposition: 'drop', reason: 'HOP_LIMIT_EXHAUSTED' });
  });

  it('drops unauthorized carry authorization', () => {
    const inbound = baseFrame({ delegation: { hops_remaining: 1 } });
    const unauthorized = evaluateRelayPolicy(PARTICIPANT, inbound, {
      authorized: false,
      carry_scope_ref: inbound.carry_scope_ref,
    });
    assert.deepEqual(unauthorized, { disposition: 'drop', reason: 'CARRY_NOT_AUTHORIZED' });

    const scopeMismatch = evaluateRelayPolicy(PARTICIPANT, inbound, {
      authorized: true,
      carry_scope_ref: 'other-scope',
    });
    assert.deepEqual(scopeMismatch, { disposition: 'drop', reason: 'CARRY_NOT_AUTHORIZED' });
  });

  it('never relays for a non-participating device', () => {
    const inbound = baseFrame({ delegation: { hops_remaining: 3 } });
    const outcome = evaluateRelayPolicy(NON_PARTICIPANT, inbound, {
      authorized: true,
      carry_scope_ref: inbound.carry_scope_ref,
    });
    assert.deepEqual(outcome, { disposition: 'drop', reason: 'NON_PARTICIPATING_DEVICE' });
    assert.equal(participationGate(NON_PARTICIPANT), false);
    assert.equal(participationGate(PARTICIPANT), true);
  });

  it('does not decrypt or inspect payload plaintext', () => {
    const payload = sealedPayloadWithPlaintextTrap('digest-opaque-only');
    const inbound = baseFrame({
      delegation: { hops_remaining: 1 },
      payload,
    });
    const outcome = evaluateRelayPolicy(PARTICIPANT, inbound, {
      authorized: true,
      carry_scope_ref: inbound.carry_scope_ref,
    });
    assert.equal(outcome.disposition, 'forward');
    payload.assertNoPlaintextAccess();
  });

  it('keeps relay-policy free of decryption and COSE decode imports', () => {
    const source = readFileSync(join(import.meta.dirname, 'relay-policy.ts'), 'utf8');
    assert.equal(/\bdecodeCose/.test(source), false);
    assert.equal(/\bdecrypt\b/i.test(source), false);
    assert.equal(/from\s+['"].*cose-profile/.test(source), false);
  });
});