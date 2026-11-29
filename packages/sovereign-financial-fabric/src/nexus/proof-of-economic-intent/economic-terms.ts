import type { CanonicalEconomicTerms } from './types.ts';
import { peiObjectCommitment } from './crypto.ts';

export function canonicalEconomicTermsCommitment(terms: CanonicalEconomicTerms): string {
  return peiObjectCommitment('SFF_PROOF_OF_ECONOMIC_INTENT_V1', {
    kind: 'CANONICAL_ECONOMIC_TERMS_V1',
    actionType: terms.actionType,
    sourceAccountRef: terms.sourceAccountRef,
    destinationAccountRef: terms.destinationAccountRef,
    currency: terms.currency,
    amountMinor: terms.amountMinor,
    maximumFeesMinor: terms.maximumFeesMinor,
    minimumProceedsMinor: terms.minimumProceedsMinor,
    maximumSlippageBps: terms.maximumSlippageBps,
    transactionPurpose: terms.transactionPurpose,
    deliveryConditions: terms.deliveryConditions,
    quoteRef: terms.quoteRef,
    settlementRouteConstraints: terms.settlementRouteConstraints,
    executionDeadline: terms.executionDeadline,
  });
}

export function validateCanonicalEconomicTerms(terms: CanonicalEconomicTerms): readonly string[] {
  const reasons: string[] = [];
  if (!/^\d+$/.test(terms.amountMinor)) {
    reasons.push('AMOUNT_NOT_INTEGER_MINOR_UNITS');
  }
  if (!/^\d+$/.test(terms.maximumFeesMinor)) {
    reasons.push('MAX_FEES_NOT_INTEGER_MINOR_UNITS');
  }
  if (!/^\d+$/.test(terms.minimumProceedsMinor)) {
    reasons.push('MIN_PROCEEDS_NOT_INTEGER_MINOR_UNITS');
  }
  if (!/^\d+$/.test(terms.maximumSlippageBps)) {
    reasons.push('SLIPPAGE_BPS_NOT_INTEGER');
  }
  if (terms.actionType.length === 0) {
    reasons.push('ACTION_TYPE_REQUIRED');
  }
  return Object.freeze(reasons);
}