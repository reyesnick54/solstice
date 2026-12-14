import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant, isUtcInstant } from '@solstice/domain';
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
import { createTransportAttempt } from '../transport/transport-attempt.ts';
import {
  createReyBeamLifetimeObject,
  evaluateLifetimeGate,
  isApplicationLifetimeExpired,
  propagateApplicationExpiryToDependent,
  recordTransportObservation,
  validateDependentApplicationLifetime,
} from './lifetime.ts';

function fixtureObject(lifetime: string) {
  return createImmutableApplicationObject({
    object_id: asReyBeamObjectId('obj-lifetime'),
    object_key: asReyBeamObjectKey('key-lifetime'),
    envelope_digest: asReyBeamEnvelopeDigest('digest-lifetime'),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(5_00n, 'USD'),
      memo: 'lifetime-fixture',
    }),
    recipient_authority: Object.freeze({
      recipient_ref: 'recipient-lifetime',
      authority_digest: 'auth-digest-lifetime',
    }),
    lifetime_deadline: asUtcInstant(lifetime),
  });
}

describe('ReyBeam durable lifetime clocks', () => {
  it('rejects accept when the application lifetime is expired', () => {
    const immutable = fixtureObject('2026-12-15T00:00:00Z');
    const object = createReyBeamLifetimeObject(immutable);
    const clock = new FrozenClock(asUtcInstant('2026-12-15T00:00:01Z'));

    assert.equal(isApplicationLifetimeExpired(clock, object), true);
    const decision = evaluateLifetimeGate(clock, object, { attempt: null }, 'accept');
    assert.deepEqual(decision, { allowed: false, code: 'APPLICATION_EXPIRED' });
  });

  it('never renews the application deadline from a transport observation', () => {
    const immutable = fixtureObject('2026-12-20T12:00:00Z');
    const object = createReyBeamLifetimeObject(immutable);
    const beforeDeadline = object.application_deadline;

    const attempt = createTransportAttempt(immutable, {
      attempt_id: asReyBeamAttemptId('attempt-lifetime'),
      ingress_domain: asReyBeamDomain('origin.mesh'),
      egress_domain: asReyBeamDomain('relay.mesh'),
      selected_profile: asReyBeamTransportProfile('store-and-forward-v0'),
      fragment_progress: { fragments_total: 1, fragments_delivered: 0 },
      durable_handoff_state: { kind: 'none' },
      retries: { count: 0 },
      transport_lifetime_deadline: asUtcInstant('2026-12-19T00:00:00Z'),
    });

    const recorded = recordTransportObservation(object, attempt, {
      durable_handoff_state: {
        kind: 'handed_off',
        holder_domain: asReyBeamDomain('relay.mesh'),
        at: asUtcInstant('2026-12-25T00:00:00Z'),
      },
      next_contact_hint: {
        route_id: 'late-hop',
        suggested_contact_at: asUtcInstant('2026-12-31T23:59:59Z'),
      },
    });

    assert.equal(recorded.object.application_deadline, beforeDeadline);
    assert.equal(recorded.object, object);
    assert.equal(recorded.attempt.remaining_lifetime_bound.deadline, immutable.lifetime_deadline);
    assert.equal(recorded.attempt.transport_lifetime_deadline, attempt.transport_lifetime_deadline);
  });

  it('keeps lifetime timestamps as UTC instants', () => {
    const immutable = fixtureObject('2026-12-14T18:30:00.123Z');
    const object = createReyBeamLifetimeObject(immutable);

    assert.equal(isUtcInstant(object.application_deadline), true);
    assert.match(object.application_deadline, /Z$/);

    const attempt = createTransportAttempt(immutable, {
      attempt_id: asReyBeamAttemptId('attempt-utc'),
      ingress_domain: asReyBeamDomain('origin.mesh'),
      egress_domain: asReyBeamDomain('edge.mesh'),
      selected_profile: asReyBeamTransportProfile('low-power-v0'),
      fragment_progress: { fragments_total: 2, fragments_delivered: 1 },
      durable_handoff_state: { kind: 'none' },
      retries: { count: 0 },
    });

    assert.equal(isUtcInstant(attempt.transport_lifetime_deadline), true);
    assert.equal(isUtcInstant(attempt.remaining_lifetime_bound.deadline), true);
  });

  it('propagates parent expiry to dependents and rejects over-long child deadlines', () => {
    const parent = createReyBeamLifetimeObject(fixtureObject('2026-12-10T00:00:00Z'));
    const dependent = Object.freeze({
      object_id: asReyBeamObjectId('obj-child'),
      application_deadline: asUtcInstant('2026-12-20T00:00:00Z'),
      parent_object_id: parent.object_id,
    });

    assert.deepEqual(validateDependentApplicationLifetime(dependent, parent), {
      allowed: false,
      code: 'DEPENDENT_EXPIRES_AFTER_PARENT',
    });

    const propagated = propagateApplicationExpiryToDependent(dependent, parent);
    assert.equal(propagated.application_deadline, parent.application_deadline);
  });

  it('blocks forward and receipt issue when transport lifetime elapsed while application is still valid', () => {
    const immutable = fixtureObject('2026-12-31T23:59:59Z');
    const object = createReyBeamLifetimeObject(immutable);
    const attempt = createTransportAttempt(immutable, {
      attempt_id: asReyBeamAttemptId('attempt-expired-transport'),
      ingress_domain: asReyBeamDomain('origin.mesh'),
      egress_domain: asReyBeamDomain('relay.mesh'),
      selected_profile: asReyBeamTransportProfile('store-and-forward-v0'),
      fragment_progress: { fragments_total: 1, fragments_delivered: 0 },
      durable_handoff_state: { kind: 'none' },
      retries: { count: 0 },
      transport_lifetime_deadline: asUtcInstant('2026-12-14T12:00:00Z'),
    });
    const clock = new FrozenClock(asUtcInstant('2026-12-14T12:00:01Z'));

    assert.deepEqual(evaluateLifetimeGate(clock, object, { attempt }, 'forward'), {
      allowed: false,
      code: 'TRANSPORT_EXPIRED',
    });
    assert.deepEqual(evaluateLifetimeGate(clock, object, { attempt }, 'issue_receipt'), {
      allowed: false,
      code: 'TRANSPORT_EXPIRED',
    });
    assert.deepEqual(evaluateLifetimeGate(clock, object, { attempt: null }, 'accept'), {
      allowed: true,
    });
  });
});