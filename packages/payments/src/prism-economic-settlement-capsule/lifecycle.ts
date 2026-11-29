import {
  ESC_LIFECYCLE_STATES,
  ESC_TERMINAL_STATES,
  type EscLifecycleStatus,
} from './constants.ts';

const transitions: Readonly<Record<EscLifecycleStatus, readonly EscLifecycleStatus[]>> = Object.freeze({
  DRAFT: Object.freeze(['VALIDATED', 'CANCELLED', 'EXPIRED']),
  VALIDATED: Object.freeze(['QUOTED', 'AUTHORIZATION_PENDING', 'CANCELLED', 'EXPIRED']),
  QUOTED: Object.freeze(['AUTHORIZATION_PENDING', 'CANCELLED', 'EXPIRED']),
  AUTHORIZATION_PENDING: Object.freeze(['AUTHORIZED', 'CANCELLED', 'EXPIRED', 'EXCEPTION']),
  AUTHORIZED: Object.freeze(['RESERVATION_PENDING', 'CANCELLED', 'EXPIRED', 'EXCEPTION']),
  RESERVATION_PENDING: Object.freeze(['RESERVED', 'CANCELLED', 'EXPIRED', 'EXCEPTION']),
  RESERVED: Object.freeze(['READY_FOR_EXECUTION', 'CANCELLED', 'EXPIRED', 'EXCEPTION']),
  READY_FOR_EXECUTION: Object.freeze(['EXECUTING', 'CANCELLED', 'EXPIRED', 'EXCEPTION']),
  EXECUTING: Object.freeze(['PARTIALLY_SETTLED', 'FINALITY_PENDING', 'EXCEPTION', 'CANCELLED']),
  PARTIALLY_SETTLED: Object.freeze(['EXECUTING', 'FINALITY_PENDING', 'EXCEPTION', 'COMPENSATION_PENDING']),
  FINALITY_PENDING: Object.freeze(['FINALIZED', 'EXCEPTION', 'COMPENSATION_PENDING']),
  FINALIZED: Object.freeze(['RECONCILED', 'EXCEPTION']),
  RECONCILED: Object.freeze([]),
  EXPIRED: Object.freeze([]),
  CANCELLED: Object.freeze([]),
  EXCEPTION: Object.freeze(['COMPENSATION_PENDING', 'CANCELLED', 'READY_FOR_EXECUTION']),
  COMPENSATION_PENDING: Object.freeze(['COMPENSATED', 'EXCEPTION']),
  COMPENSATED: Object.freeze([]),
});

export function assertEscLifecycleTransition(from: EscLifecycleStatus, to: EscLifecycleStatus): void {
  if (!ESC_LIFECYCLE_STATES.includes(to)) {
    throw new Error(`unknown ESC lifecycle status: ${to}`);
  }
  const allowed = transitions[from];
  if (!allowed.includes(to)) {
    throw new Error(`illegal ESC lifecycle transition ${from} -> ${to}`);
  }
}

export function isTerminalEscStatus(status: EscLifecycleStatus): boolean {
  return ESC_TERMINAL_STATES.has(status);
}

export function mayExecuteCapsule(status: EscLifecycleStatus): boolean {
  return status === 'READY_FOR_EXECUTION';
}

export function mayResumeAfterException(status: EscLifecycleStatus): boolean {
  return status === 'EXCEPTION' || status === 'PARTIALLY_SETTLED';
}