import type { EmpMessageLifecycleState } from './constants.ts';

const TERMINAL: ReadonlySet<EmpMessageLifecycleState> = new Set(['REJECTED', 'EXPIRED', 'SUPERSEDED']);

const TRANSITIONS: Record<EmpMessageLifecycleState, readonly EmpMessageLifecycleState[]> = {
  CREATED: ['ENCRYPTED', 'REJECTED'],
  ENCRYPTED: ['SUBMITTED', 'REJECTED'],
  SUBMITTED: ['DELIVERED', 'REJECTED', 'EXPIRED'],
  DELIVERED: ['ACKNOWLEDGED', 'VALIDATED', 'REJECTED', 'EXPIRED'],
  ACKNOWLEDGED: ['VALIDATED', 'REJECTED', 'EXPIRED', 'SUPERSEDED'],
  VALIDATED: ['SUPERSEDED'],
  REJECTED: [],
  EXPIRED: [],
  SUPERSEDED: [],
};

export function assertEmpLifecycleTransition(
  from: EmpMessageLifecycleState,
  to: EmpMessageLifecycleState,
): void {
  if (from === to) {
    return;
  }
  if (TERMINAL.has(from)) {
    throw new Error(`EMP lifecycle cannot leave terminal state ${from}`);
  }
  const allowed = TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new Error(`EMP lifecycle forbids ${from} -> ${to}`);
  }
}

export function isTerminalEmpLifecycle(state: EmpMessageLifecycleState): boolean {
  return TERMINAL.has(state);
}