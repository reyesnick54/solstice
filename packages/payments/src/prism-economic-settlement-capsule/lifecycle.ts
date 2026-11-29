import {
  ESC_LIFECYCLE_STATES,
  ESC_TERMINAL_STATES,
  type EscLifecycleStatus,
} from './constants.ts';

const transitions: Record<EscLifecycleStatus, readonly EscLifecycleStatus[]> = {
  DRAFT: ['VALIDATED', 'CANCELLED', 'EXPIRED'],
  VALIDATED: ['QUOTED', 'AUTHORIZATION_PENDING', 'CANCELLED', 'EXPIRED'],
  QUOTED: ['AUTHORIZATION_PENDING', 'CANCELLED', 'EXPIRED'],
  AUTHORIZATION_PENDING: ['AUTHORIZED', 'CANCELLED', 'EXPIRED', 'EXCEPTION'],
  AUTHORIZED: ['RESERVATION_PENDING', 'CANCELLED', 'EXPIRED', 'EXCEPTION'],
  RESERVATION_PENDING: ['RESERVED', 'CANCELLED', 'EXPIRED', 'EXCEPTION'],
  RESERVED: ['READY_FOR_EXECUTION', 'CANCELLED', 'EXPIRED', 'EXCEPTION'],
  READY_FOR_EXECUTION: ['EXECUTING', 'CANCELLED', 'EXPIRED', 'EXCEPTION'],
  EXECUTING: ['PARTIALLY_SETTLED', 'FINALITY_PENDING', 'EXCEPTION', 'CANCELLED'],
  PARTIALLY_SETTLED: ['EXECUTING', 'FINALITY_PENDING', 'EXCEPTION', 'COMPENSATION_PENDING'],
  FINALITY_PENDING: ['FINALIZED', 'EXCEPTION', 'COMPENSATION_PENDING'],
  FINALIZED: ['RECONCILED', 'EXCEPTION'],
  RECONCILED: [],
  EXPIRED: [],
  CANCELLED: [],
  EXCEPTION: ['COMPENSATION_PENDING', 'CANCELLED', 'READY_FOR_EXECUTION'],
  COMPENSATION_PENDING: ['COMPENSATED', 'EXCEPTION'],
  COMPENSATED: [],
};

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