import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import { createImmutableApplicationObject } from '../application/application-object.ts';
import {
  asReyBeamAttemptId,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  asReyBeamTransportProfile,
} from '../ids.ts';
import {
  addRouteHint,
  applyTransitObservation,
  createTransportAttempt,
  transitPatchDisjointFromImmutable,
} from './transport-attempt.ts';

describe('transport attempt immutability boundary', () => {
  it('keeps compile-time disjoint transit patches', () => {
    assert.equal(transitPatchDisjointFromImmutable, true);
  });

  it('does not mutate the immutable application object when transit state changes', () => {
    const object = createImmutableApplicationObject({
      object_id: asReyBeamObjectId('obj-1'),
      object_key: asReyBeamObjectKey('key-alpha'),
      envelope_digest: asReyBeamEnvelopeDigest('digest-aaa'),
      economic_terms: Object.freeze({
        transfer: Money.fromMinorUnits(25_00n, 'USD'),
        memo: 'wave0-fixture',
      }),
      recipient_authority: Object.freeze({
        recipient_ref: 'recipient-1',
        authority_digest: 'auth-digest-1',
      }),
      lifetime_deadline: asUtcInstant('2026-12-31T23:59:59Z'),
    });
    const before = structuredClone({
      object_id: object.object_id,
      object_key: object.object_key,
      envelope_digest: object.envelope_digest,
      economic_terms: {
        transfer: {
          currency: object.economic_terms.transfer.currency,
          minorUnits: object.economic_terms.transfer.minorUnits,
        },
        memo: object.economic_terms.memo,
      },
      recipient_authority: { ...object.recipient_authority },
      lifetime_deadline: object.lifetime_deadline,
    });

    const attempt = createTransportAttempt(object, {
      attempt_id: asReyBeamAttemptId('attempt-1'),
      ingress_domain: asReyBeamDomain('origin.mesh'),
      egress_domain: asReyBeamDomain('relay.mesh'),
      selected_profile: asReyBeamTransportProfile('store-and-forward-v0'),
      fragment_progress: { fragments_total: 4, fragments_delivered: 0 },
      durable_handoff_state: { kind: 'none' },
      retries: { count: 0 },
    });

    const afterObservations = applyTransitObservation(attempt, {
      ingress_domain: asReyBeamDomain('relay-a.mesh'),
      egress_domain: asReyBeamDomain('relay-b.mesh'),
      fragment_progress: { fragments_total: 4, fragments_delivered: 2 },
      durable_handoff_state: {
        kind: 'handed_off',
        holder_domain: asReyBeamDomain('relay-a.mesh'),
        at: asUtcInstant('2026-12-14T07:00:00Z'),
      },
      retries: { count: 1, last_outcome: 'partial' },
    });

    addRouteHint(afterObservations, {
      route_id: 'hop-via-satellite-7',
      suggested_contact_at: asUtcInstant('2026-12-14T08:15:00Z'),
      note: 'mesh congestion bypass',
    });

    const after = {
      object_id: object.object_id,
      object_key: object.object_key,
      envelope_digest: object.envelope_digest,
      economic_terms: {
        transfer: {
          currency: object.economic_terms.transfer.currency,
          minorUnits: object.economic_terms.transfer.minorUnits,
        },
        memo: object.economic_terms.memo,
      },
      recipient_authority: { ...object.recipient_authority },
      lifetime_deadline: object.lifetime_deadline,
    };

    assert.deepEqual(after, before);
    assert.equal(Object.isFrozen(object), true);
    assert.equal(Object.isFrozen(object.economic_terms), true);
    assert.equal(Object.isFrozen(object.recipient_authority), true);
  });

  it('leaves object_key and envelope_digest unchanged when adding a route hint', () => {
    const object = createImmutableApplicationObject({
      object_id: asReyBeamObjectId('obj-2'),
      object_key: asReyBeamObjectKey('key-beta'),
      envelope_digest: asReyBeamEnvelopeDigest('digest-bbb'),
      economic_terms: Object.freeze({
        transfer: Money.fromMinorUnits(10_00n, 'USD'),
        memo: 'hint-test',
      }),
      recipient_authority: Object.freeze({
        recipient_ref: 'recipient-2',
        authority_digest: 'auth-digest-2',
      }),
      lifetime_deadline: asUtcInstant('2026-12-20T00:00:00Z'),
    });

    const attempt = createTransportAttempt(object, {
      attempt_id: asReyBeamAttemptId('attempt-2'),
      ingress_domain: asReyBeamDomain('origin.mesh'),
      egress_domain: asReyBeamDomain('edge.mesh'),
      selected_profile: asReyBeamTransportProfile('low-power-v0'),
      fragment_progress: { fragments_total: 1, fragments_delivered: 0 },
      durable_handoff_state: { kind: 'queued', holder_domain: asReyBeamDomain('edge.mesh') },
      retries: { count: 0 },
    });

    const keyed = {
      object_key: attempt.immutable_binding.object_key,
      envelope_digest: attempt.immutable_binding.envelope_digest,
    };

    const withHint = addRouteHint(attempt, {
      route_id: 'terrestrial-fallback-3',
      suggested_contact_at: asUtcInstant('2026-12-14T09:00:00Z'),
    });

    assert.deepEqual(
      {
        object_key: withHint.immutable_binding.object_key,
        envelope_digest: withHint.immutable_binding.envelope_digest,
      },
      keyed,
    );
    assert.notEqual(withHint.next_contact_hint?.route_id, attempt.next_contact_hint?.route_id);
  });
});