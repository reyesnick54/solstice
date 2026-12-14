import { isUtcInstant, type UtcInstant } from '@solstice/domain';
import { type Clock, isExpired } from '@solstice/config';

import type { ImmutableApplicationObject } from '../application/application-object.ts';
import type { ReyBeamObjectId } from '../ids.ts';
import type { TransitObservationPatch, TransportAttempt } from '../transport/transport-attempt.ts';
import { applyTransitObservation } from '../transport/transport-attempt.ts';

/**
 * Durable application-layer view of a ReyBeam object. Application lifetime is
 * fixed at authoring time; transport observations never mutate it.
 */
export type ReyBeamLifetimeObject = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly application_deadline: UtcInstant;
  readonly parent_object_id: ReyBeamObjectId | null;
}>;

export type LifetimeOperation = 'accept' | 'forward' | 'issue_receipt';

export type LifetimeRejectionCode =
  | 'APPLICATION_EXPIRED'
  | 'TRANSPORT_EXPIRED'
  | 'DEPENDENT_EXPIRES_AFTER_PARENT';

export type LifetimeDecision =
  | Readonly<{ readonly allowed: true }>
  | Readonly<{ readonly allowed: false; readonly code: LifetimeRejectionCode }>;

export type RecordTransportObservationResult = Readonly<{
  readonly object: ReyBeamLifetimeObject;
  readonly attempt: TransportAttempt;
}>;

function assertUtcInstant(value: UtcInstant, field: string): void {
  if (!isUtcInstant(value)) {
    throw new TypeError(`${field} must be a UTC instant ending with Z`);
  }
}

export function earlierApplicationDeadline(left: UtcInstant, right: UtcInstant): UtcInstant {
  assertUtcInstant(left, 'left');
  assertUtcInstant(right, 'right');
  return Date.parse(left) <= Date.parse(right) ? left : right;
}

export function createReyBeamLifetimeObject(
  object: ImmutableApplicationObject,
  parent_object_id?: ReyBeamObjectId | null,
): ReyBeamLifetimeObject {
  assertUtcInstant(object.lifetime_deadline, 'application lifetime_deadline');
  return Object.freeze({
    object_id: object.object_id,
    application_deadline: object.lifetime_deadline,
    parent_object_id: parent_object_id ?? null,
  });
}

export function isApplicationLifetimeExpired(clock: Clock, object: ReyBeamLifetimeObject): boolean {
  assertUtcInstant(object.application_deadline, 'application_deadline');
  return isExpired(object.application_deadline, clock.now());
}

export function isTransportLifetimeExpired(clock: Clock, attempt: TransportAttempt): boolean {
  assertUtcInstant(attempt.transport_lifetime_deadline, 'transport_lifetime_deadline');
  return isExpired(attempt.transport_lifetime_deadline, clock.now());
}

export function effectiveApplicationDeadline(
  object: ReyBeamLifetimeObject,
  parent: ReyBeamLifetimeObject | null,
): UtcInstant {
  if (parent === null) {
    return object.application_deadline;
  }
  return earlierApplicationDeadline(object.application_deadline, parent.application_deadline);
}

export function validateDependentApplicationLifetime(
  dependent: ReyBeamLifetimeObject,
  parent: ReyBeamLifetimeObject,
): LifetimeDecision {
  if (Date.parse(dependent.application_deadline) > Date.parse(parent.application_deadline)) {
    return { allowed: false, code: 'DEPENDENT_EXPIRES_AFTER_PARENT' };
  }
  return { allowed: true };
}

/** Lowers a dependent application deadline to the parent cap when propagation applies. */
export function propagateApplicationExpiryToDependent(
  dependent: ReyBeamLifetimeObject,
  parent: ReyBeamLifetimeObject,
): ReyBeamLifetimeObject {
  const capped = effectiveApplicationDeadline(dependent, parent);
  if (capped === dependent.application_deadline) {
    return dependent;
  }
  return Object.freeze({
    ...dependent,
    application_deadline: capped,
  });
}

export function evaluateLifetimeGate(
  clock: Clock,
  object: ReyBeamLifetimeObject,
  context: Readonly<{ readonly attempt: TransportAttempt | null }>,
  operation: LifetimeOperation,
): LifetimeDecision {
  if (isApplicationLifetimeExpired(clock, object)) {
    return { allowed: false, code: 'APPLICATION_EXPIRED' };
  }

  const attempt = context.attempt;
  if (attempt === null) {
    return { allowed: true };
  }

  if (attempt.object_id !== object.object_id) {
    throw new TypeError('Transport attempt object_id does not match ReyBeamLifetimeObject');
  }

  if (
    (operation === 'accept' || operation === 'forward' || operation === 'issue_receipt') &&
    isTransportLifetimeExpired(clock, attempt)
  ) {
    return { allowed: false, code: 'TRANSPORT_EXPIRED' };
  }

  return { allowed: true };
}

/**
 * Applies a transit observation while preserving the application lifetime clock.
 * Transport records may change relay state only; they cannot renew application deadlines.
 */
export function recordTransportObservation(
  object: ReyBeamLifetimeObject,
  attempt: TransportAttempt,
  patch: TransitObservationPatch,
): RecordTransportObservationResult {
  const nextAttempt = applyTransitObservation(attempt, patch);
  return Object.freeze({
    object,
    attempt: nextAttempt,
  });
}