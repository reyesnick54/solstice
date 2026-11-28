/**
 * Common economic transaction lifecycle for SFF 3.0 shared protocol.
 * State changes are append-only; irreversible settlement is never rewritten in place.
 */

export const ECONOMIC_TRANSACTION_STATES = [
  'CREATED',
  'VALIDATED',
  'AUTHORIZATION_PENDING',
  'AUTHORIZED',
  'FUNDS_RESERVED',
  'SUBMITTED',
  'PENDING_EXTERNAL_FINALITY',
  'FINALIZED',
  'RECONCILED',
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
  'EXCEPTION',
  'REVERSED',
] as const;

export type EconomicTransactionState = (typeof ECONOMIC_TRANSACTION_STATES)[number];

export const TERMINAL_ECONOMIC_TRANSACTION_STATES: ReadonlySet<EconomicTransactionState> = new Set([
  'RECONCILED',
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
  'REVERSED',
]);

export function isTerminalEconomicState(state: EconomicTransactionState): boolean {
  return TERMINAL_ECONOMIC_TRANSACTION_STATES.has(state);
}