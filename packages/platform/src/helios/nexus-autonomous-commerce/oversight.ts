import type { CommerceOversightSnapshot, HeliosAutonomousCommerceTask } from './types.ts';

export function buildCommerceOversightSnapshot(input: {
  readonly task: HeliosAutonomousCommerceTask;
  readonly negotiationRound: number;
  readonly quotationsCollected: number;
  readonly pendingAuthorization: boolean;
  readonly approvedBudgetMinor: bigint;
  readonly mandateRevoked: boolean;
  readonly evidenceRefs: readonly string[];
}): CommerceOversightSnapshot {
  return Object.freeze({
    task: input.task,
    negotiationRound: input.negotiationRound,
    quotationsCollected: input.quotationsCollected,
    pendingAuthorization: input.pendingAuthorization,
    approvedBudgetMinor: input.approvedBudgetMinor,
    mandateRevoked: input.mandateRevoked,
    evidenceRefs: Object.freeze([...input.evidenceRefs]),
  });
}

export type OversightAction =
  | 'INSPECT_TASK'
  | 'REVIEW_NEGOTIATION'
  | 'APPROVE_AGREEMENT'
  | 'VIEW_BUDGET'
  | 'REVOKE_MANDATE'
  | 'CANCEL_TASK'
  | 'REVIEW_SETTLEMENT_EVIDENCE';

export const AUTHORIZED_OVERSIGHT_ACTIONS: readonly OversightAction[] = Object.freeze([
  'INSPECT_TASK',
  'REVIEW_NEGOTIATION',
  'APPROVE_AGREEMENT',
  'VIEW_BUDGET',
  'REVOKE_MANDATE',
  'CANCEL_TASK',
  'REVIEW_SETTLEMENT_EVIDENCE',
]);