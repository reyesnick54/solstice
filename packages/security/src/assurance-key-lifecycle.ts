/**
 * SFF3-056 assurance vocabulary mapped to canonical KeyStatus.
 *
 * Canonical signing semantics remain in lifecycle.ts. These states document
 * institutional key-management language without weakening canonical transitions.
 */

import { type KeyStatus, canSignOrEncrypt, canVerifyOrDecrypt } from './lifecycle.ts';

export const ASSURANCE_KEY_LIFECYCLE_STATES = [
  'GENERATED',
  'ACTIVE',
  'ROTATION_PENDING',
  'ROTATED',
  'SUSPENDED',
  'REVOKED',
  'EXPIRED',
  'COMPROMISED',
  'DESTROYED',
] as const;

export type AssuranceKeyLifecycleState = (typeof ASSURANCE_KEY_LIFECYCLE_STATES)[number];

export function isAssuranceKeyLifecycleState(value: unknown): value is AssuranceKeyLifecycleState {
  return (
    typeof value === 'string' &&
    (ASSURANCE_KEY_LIFECYCLE_STATES as readonly string[]).includes(value)
  );
}

/** Maps assurance vocabulary to the canonical KeyStatus used by KeyProvider. */
export const ASSURANCE_TO_CANONICAL_STATUS: Readonly<Record<AssuranceKeyLifecycleState, KeyStatus>> =
  Object.freeze({
    GENERATED: 'PENDING',
    ACTIVE: 'ACTIVE',
    ROTATION_PENDING: 'DEPRECATED',
    ROTATED: 'DEPRECATED',
    SUSPENDED: 'DEPRECATED',
    REVOKED: 'REVOKED',
    EXPIRED: 'RETIRED',
    COMPROMISED: 'REVOKED',
    DESTROYED: 'RETIRED',
  });

export function canonicalStatusFromAssurance(state: AssuranceKeyLifecycleState): KeyStatus {
  return ASSURANCE_TO_CANONICAL_STATUS[state];
}

export function assuranceSignAllowed(state: AssuranceKeyLifecycleState): boolean {
  if (state === 'SUSPENDED' || state === 'COMPROMISED' || state === 'DESTROYED') {
    return false;
  }
  return canSignOrEncrypt(canonicalStatusFromAssurance(state));
}

export function assuranceVerifyAllowed(state: AssuranceKeyLifecycleState): boolean {
  if (
    state === 'SUSPENDED' ||
    state === 'EXPIRED' ||
    state === 'DESTROYED' ||
    state === 'COMPROMISED' ||
    state === 'REVOKED'
  ) {
    return false;
  }
  return canVerifyOrDecrypt(canonicalStatusFromAssurance(state));
}

const ASSURANCE_TRANSITIONS: Readonly<
  Record<AssuranceKeyLifecycleState, readonly AssuranceKeyLifecycleState[]>
> = Object.freeze({
  GENERATED: ['ACTIVE', 'REVOKED', 'COMPROMISED', 'DESTROYED'],
  ACTIVE: ['ROTATION_PENDING', 'SUSPENDED', 'REVOKED', 'COMPROMISED', 'EXPIRED'],
  ROTATION_PENDING: ['ROTATED', 'ACTIVE', 'REVOKED', 'COMPROMISED'],
  ROTATED: ['EXPIRED', 'REVOKED', 'COMPROMISED', 'DESTROYED'],
  SUSPENDED: ['ACTIVE', 'REVOKED', 'COMPROMISED', 'DESTROYED'],
  REVOKED: ['DESTROYED'],
  EXPIRED: ['DESTROYED', 'REVOKED'],
  COMPROMISED: ['REVOKED', 'DESTROYED'],
  DESTROYED: [],
});

export function canAssuranceTransition(
  from: AssuranceKeyLifecycleState,
  to: AssuranceKeyLifecycleState,
): boolean {
  return ASSURANCE_TRANSITIONS[from].includes(to);
}

export function assertAssuranceTransition(
  from: AssuranceKeyLifecycleState,
  to: AssuranceKeyLifecycleState,
): void {
  if (!canAssuranceTransition(from, to)) {
    throw new Error(`illegal assurance key lifecycle transition ${from} → ${to}`);
  }
}

/** Canonical KEY_STATUSES exported for cross-package assurance tests. */
export const CANONICAL_KEY_STATUSES = ['PENDING', 'ACTIVE', 'DEPRECATED', 'RETIRED', 'REVOKED'] as const;

export function allAssuranceStatesMapToCanonical(): boolean {
  return ASSURANCE_KEY_LIFECYCLE_STATES.every((state) =>
        (CANONICAL_KEY_STATUSES as readonly string[]).includes(
      canonicalStatusFromAssurance(state),
    ),
  );
}