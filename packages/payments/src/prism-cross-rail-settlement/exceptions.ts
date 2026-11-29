import type { UtcInstant } from '../../../domain/src/time.ts';
import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { CrossRailExceptionKind } from './taxonomy.ts';
import type { CrossRailExceptionRecord } from './types.ts';

export function openCrossRailException(input: {
  readonly exceptionId: string;
  readonly kind: CrossRailExceptionKind;
  readonly orchestrationId: string;
  readonly openedAt: UtcInstant;
  readonly exposureMinor: bigint;
  readonly currency: CurrencyCode;
  readonly evidenceRefs: readonly string[];
}): CrossRailExceptionRecord {
  return Object.freeze({
    exceptionId: input.exceptionId,
    kind: input.kind,
    orchestrationId: input.orchestrationId,
    openedAt: input.openedAt,
    exposureMinor: input.exposureMinor,
    currency: input.currency,
    suspended: shouldAutoSuspend(input.kind),
    evidenceRefs: Object.freeze([...input.evidenceRefs]),
  });
}

function shouldAutoSuspend(kind: CrossRailExceptionKind): boolean {
  switch (kind) {
    case 'PROVIDER_FUNDING_REVERSED':
    case 'CARD_CHARGEBACK':
    case 'BANK_PAYMENT_RETURN':
    case 'REORG_BEFORE_FINALITY':
    case 'CONFLICTING_PROVIDER_STATE':
    case 'INSTITUTION_UNAVAILABLE':
      return true;
    default:
      return false;
  }
}

export function classifyProviderConflict(
  states: readonly string[],
): CrossRailExceptionKind | null {
  const uniq = new Set(states);
  if (uniq.size > 1) {
    return 'CONFLICTING_PROVIDER_STATE';
  }
  if (states.includes('UNKNOWN') || states.length === 0) {
    return 'UNKNOWN_EXTERNAL_OUTCOME';
  }
  return null;
}