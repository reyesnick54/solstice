import type { UtcInstant } from '../../../domain/src/time.ts';
import { evidenceIsStale, resolveFreshnessPolicy, type FreshnessPolicyKey } from './freshness-policies.ts';
import type { CryptographicLedgerTwinRecord } from './ledger-twin.ts';
import { reason, type SpendabilityReason } from './reason-codes.ts';
import type { InstitutionalAccountFinancialView } from './types.ts';

export type FinancialStateVerificationInput = {
  readonly view: InstitutionalAccountFinancialView;
  readonly twin: CryptographicLedgerTwinRecord;
  readonly now: UtcInstant;
  readonly freshnessKey: FreshnessPolicyKey;
  readonly accountType: string;
  readonly settlementRail: string;
};

export type FinancialStateVerificationResult =
  | { readonly ok: true; readonly freshnessPolicyRef: string }
  | { readonly ok: false; readonly reasons: readonly SpendabilityReason[] };

/**
 * Evidence Verification Engine adapter for institutional financial state.
 * Fail closed when evidence is incomplete, stale, or disputed.
 */
export function verifyInstitutionalFinancialState(
  input: FinancialStateVerificationInput,
): FinancialStateVerificationResult {
  const reasons: SpendabilityReason[] = [];
  const policy = resolveFreshnessPolicy(input.freshnessKey, input.accountType);

  if (input.view.reconciliationStatus === 'BREAK') {
    reasons.push(reason('RECONCILIATION_UNRESOLVED', 'Provider reconciliation break is unresolved', 'ADMIN'));
  }

  if (input.view.reconciliationStatus === 'UNKNOWN') {
    reasons.push(reason('FINANCIAL_STATE_UNVERIFIED', 'Financial state has not been verified', 'ADMIN'));
  }

  if (evidenceIsStale(input.view.evidenceObservedAt, input.now, policy.maxAgeMs)) {
    reasons.push(reason('EVIDENCE_STALE', `Evidence exceeded ${policy.maxAgeMs}ms freshness bound`, 'INSTITUTION'));
  }

  if (input.twin.evidenceRef !== input.view.evidenceRef) {
    reasons.push(reason('FINANCIAL_STATE_UNVERIFIED', 'Ledger twin evidence reference mismatch', 'ADMIN'));
  }

  const ledgerProviderDelta =
    input.view.ledgerBalanceMinor > input.view.verifiedAvailableMinor + input.view.restrictedMinor
      ? input.view.ledgerBalanceMinor - input.view.verifiedAvailableMinor - input.view.restrictedMinor
      : 0n;

  if (ledgerProviderDelta > 0n && input.view.reconciliationStatus !== 'MATCHED') {
    reasons.push(reason('CONFLICTING_BALANCES', 'Ledger and verified provider balances conflict', 'ADMIN'));
  }

  if (reasons.length > 0) {
    return Object.freeze({ ok: false, reasons: Object.freeze(reasons) });
  }

  return Object.freeze({ ok: true, freshnessPolicyRef: policy.policyRef });
}