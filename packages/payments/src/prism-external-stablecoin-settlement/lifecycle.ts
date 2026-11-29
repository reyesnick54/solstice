import type { ExternalFundingLifecycleStage } from './types.ts';

const TERMINAL: ReadonlySet<ExternalFundingLifecycleStage> = new Set(['RECONCILED', 'REJECTED', 'REFUNDED']);

const TRANSITIONS: ReadonlyMap<ExternalFundingLifecycleStage, readonly ExternalFundingLifecycleStage[]> =
  new Map(
    (
      [
        ['CREATED', ['AWAITING_FUNDING', 'REJECTED']],
        ['AWAITING_FUNDING', ['EXTERNAL_FUNDS_DETECTED', 'REJECTED']],
        ['EXTERNAL_FUNDS_DETECTED', ['COMPLIANCE_PENDING', 'REJECTED', 'EXCEPTION']],
        ['COMPLIANCE_PENDING', ['EXTERNAL_FINALITY_PENDING', 'REJECTED']],
        ['EXTERNAL_FINALITY_PENDING', ['EXTERNAL_FINALITY_VERIFIED', 'REJECTED', 'EXCEPTION']],
        ['EXTERNAL_FINALITY_VERIFIED', ['FIAT_CONVERSION_PENDING', 'REJECTED']],
        ['FIAT_CONVERSION_PENDING', ['FIAT_SETTLEMENT_CONFIRMED', 'REJECTED', 'EXCEPTION']],
        ['FIAT_SETTLEMENT_CONFIRMED', ['LEDGER_POSTING_AUTHORIZED', 'REJECTED']],
        ['LEDGER_POSTING_AUTHORIZED', ['CREDITED', 'REJECTED']],
        ['CREDITED', ['RECONCILED', 'EXCEPTION']],
        ['RECONCILED', []],
        ['REJECTED', ['REFUND_PENDING']],
        ['EXCEPTION', ['REFUND_PENDING', 'REJECTED']],
        ['REFUND_PENDING', ['REFUNDED', 'EXCEPTION']],
        ['REFUNDED', []],
      ] as const
    ).map(([from, to]) => [from, Object.freeze(to)]),
  );

export type LifecycleTransitionResult =
  | { readonly ok: true; readonly stage: ExternalFundingLifecycleStage }
  | { readonly ok: false; readonly code: 'ILLEGAL_TRANSITION' | 'TERMINAL_STAGE' };

export function canTransition(
  from: ExternalFundingLifecycleStage,
  to: ExternalFundingLifecycleStage,
): boolean {
  if (TERMINAL.has(from)) {
    return false;
  }
  const allowed = TRANSITIONS.get(from) ?? [];
  return allowed.includes(to);
}

export function advanceLifecycle(
  from: ExternalFundingLifecycleStage,
  to: ExternalFundingLifecycleStage,
): LifecycleTransitionResult {
  if (TERMINAL.has(from) && from !== to) {
    return { ok: false, code: 'TERMINAL_STAGE' };
  }
  if (!canTransition(from, to)) {
    return { ok: false, code: 'ILLEGAL_TRANSITION' };
  }
  return { ok: true, stage: to };
}

export function eligibleFiatFundingStage(stage: ExternalFundingLifecycleStage): boolean {
  return stage === 'FIAT_SETTLEMENT_CONFIRMED' || stage === 'LEDGER_POSTING_AUTHORIZED' || stage === 'CREDITED' || stage === 'RECONCILED';
}