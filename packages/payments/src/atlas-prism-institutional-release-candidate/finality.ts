import { UNIFIED_FINALITY_PHASES, type UnifiedFinalityPhase } from './constants.ts';

export type UnifiedFinalityState = {
  readonly phase: UnifiedFinalityPhase;
  readonly observedAt: string;
  readonly authoritativeForSpend: boolean;
  readonly evidenceRef: string | null;
};

const SPENDABLE_PHASES = new Set<UnifiedFinalityPhase>(['FIAT_SETTLEMENT', 'NATIVE_ASSET_DELIVERY', 'RECONCILIATION']);

export function advanceUnifiedFinality(
  current: UnifiedFinalityPhase,
  next: UnifiedFinalityPhase,
): { readonly allowed: true } | { readonly allowed: false; readonly reason: string } {
  const currentIdx = UNIFIED_FINALITY_PHASES.indexOf(current);
  const nextIdx = UNIFIED_FINALITY_PHASES.indexOf(next);
  if (currentIdx < 0 || nextIdx < 0) {
    return Object.freeze({ allowed: false, reason: 'UNKNOWN_PHASE' });
  }
  if (next === 'REFUND_OR_RETURN' || next === 'DISPUTED_SETTLEMENT') {
    return Object.freeze({ allowed: true });
  }
  if (nextIdx < currentIdx) {
    return Object.freeze({ allowed: false, reason: 'FINALITY_REGRESSION' });
  }
  return Object.freeze({ allowed: true });
}

export function finalityGrantsSpendability(phase: UnifiedFinalityPhase): boolean {
  return SPENDABLE_PHASES.has(phase);
}

export function interpretPrismReceiptStatus(
  status: 'SUBMITTED' | 'FINALIZED' | 'EXCEPTION',
): UnifiedFinalityPhase {
  switch (status) {
    case 'SUBMITTED':
      return 'PROVIDER_ACKNOWLEDGEMENT';
    case 'FINALIZED':
      return 'FIAT_SETTLEMENT';
    case 'EXCEPTION':
      return 'DISPUTED_SETTLEMENT';
    default:
      return 'PROVISIONAL_SETTLEMENT';
  }
}