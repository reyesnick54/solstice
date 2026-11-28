import {
  type EconomicTransactionState,
  isTerminalEconomicState,
} from './states.ts';

export const ECONOMIC_STATE_RANK: Readonly<Record<EconomicTransactionState, number>> = Object.freeze({
  CREATED: 10,
  VALIDATED: 20,
  AUTHORIZATION_PENDING: 30,
  AUTHORIZED: 40,
  FUNDS_RESERVED: 50,
  SUBMITTED: 60,
  PENDING_EXTERNAL_FINALITY: 70,
  FINALIZED: 80,
  EXCEPTION: 75,
  RECONCILED: 90,
  REJECTED: 95,
  EXPIRED: 95,
  CANCELLED: 95,
  REVERSED: 100,
});

export const PERMITTED_ECONOMIC_TRANSITIONS: Readonly<
  Record<EconomicTransactionState, readonly EconomicTransactionState[]>
> = Object.freeze({
  CREATED: Object.freeze(['VALIDATED', 'REJECTED', 'EXPIRED', 'CANCELLED']),
  VALIDATED: Object.freeze(['AUTHORIZATION_PENDING', 'REJECTED', 'CANCELLED']),
  AUTHORIZATION_PENDING: Object.freeze(['AUTHORIZED', 'REJECTED', 'EXPIRED', 'CANCELLED']),
  AUTHORIZED: Object.freeze(['FUNDS_RESERVED', 'REJECTED', 'CANCELLED']),
  FUNDS_RESERVED: Object.freeze(['SUBMITTED', 'REJECTED', 'CANCELLED']),
  SUBMITTED: Object.freeze(['PENDING_EXTERNAL_FINALITY', 'REJECTED', 'EXCEPTION']),
  PENDING_EXTERNAL_FINALITY: Object.freeze(['FINALIZED', 'REJECTED', 'EXCEPTION']),
  FINALIZED: Object.freeze(['RECONCILED', 'EXCEPTION', 'REVERSED']),
  RECONCILED: Object.freeze(['REVERSED']),
  EXCEPTION: Object.freeze(['PENDING_EXTERNAL_FINALITY', 'REJECTED', 'CANCELLED', 'REVERSED']),
  REJECTED: Object.freeze([]),
  EXPIRED: Object.freeze([]),
  CANCELLED: Object.freeze([]),
  REVERSED: Object.freeze([]),
});

export type EconomicTransactionRecord = {
  readonly transactionId: string;
  readonly state: EconomicTransactionState;
  readonly stateEnteredAt: string;
  readonly irreversibleFinalityAt: string | null;
  readonly reversalTransactionId: string | null;
};

export function applyEconomicTransition(
  record: EconomicTransactionRecord,
  incoming: EconomicTransactionState,
  now: string,
  reversalTransactionId: string | null = null,
): { readonly record: EconomicTransactionRecord; readonly applied: boolean; readonly reason: string } {
  if (record.state === incoming) {
    return { record, applied: false, reason: 'IDEMPOTENT' };
  }

  const allowed = PERMITTED_ECONOMIC_TRANSITIONS[record.state];
  if (!(allowed as readonly string[]).includes(incoming)) {
    return { record, applied: false, reason: 'INVALID_STATE_TRANSITION' };
  }

  const currentRank = ECONOMIC_STATE_RANK[record.state];
  const incomingRank = ECONOMIC_STATE_RANK[incoming];
  if (incomingRank < currentRank && incoming !== 'EXCEPTION') {
    return { record, applied: false, reason: 'LATE_STATUS_DOES_NOT_REGRESS' };
  }

  if (isTerminalEconomicState(record.state) && record.state !== incoming) {
    if (record.state === 'RECONCILED' && incoming === 'REVERSED') {
      if (!reversalTransactionId) {
        return { record, applied: false, reason: 'REVERSAL_REQUIRES_NEW_TRANSACTION' };
      }
    } else {
      return { record, applied: false, reason: 'TERMINAL_STATE_LOCKED' };
    }
  }

  if (record.irreversibleFinalityAt !== null && incoming !== 'REVERSED' && incoming !== 'EXCEPTION') {
    if (incomingRank < ECONOMIC_STATE_RANK.FINALIZED) {
      return { record, applied: false, reason: 'IRREVERSIBLE_FINALITY_LOCKED' };
    }
  }

  const next: EconomicTransactionRecord = Object.freeze({
    ...record,
    state: incoming,
    stateEnteredAt: now,
    irreversibleFinalityAt:
      incoming === 'FINALIZED' || incoming === 'RECONCILED'
        ? (record.irreversibleFinalityAt ?? now)
        : record.irreversibleFinalityAt,
    reversalTransactionId:
      incoming === 'REVERSED' ? (reversalTransactionId ?? record.reversalTransactionId) : record.reversalTransactionId,
  });

  return { record: next, applied: true, reason: 'APPLIED' };
}