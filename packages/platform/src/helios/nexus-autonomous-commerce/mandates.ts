import type { CommercialMandate } from './types.ts';

export type MandateCheckResult =
  | { readonly permitted: true }
  | { readonly permitted: false; readonly code: string };

export function checkCommercialMandate(
  mandate: CommercialMandate,
  input: {
    readonly amountMinor: bigint;
    readonly counterpartyRef: string;
    readonly contractDurationHours: number;
  },
): MandateCheckResult {
  if (mandate.revoked) {
    return { permitted: false, code: 'MANDATE_REVOKED' };
  }
  if (input.amountMinor > mandate.aggregateSpendingLimitMinor) {
    return { permitted: false, code: 'MANDATE_SPENDING_LIMIT' };
  }
  if (input.contractDurationHours > mandate.maxContractDurationHours) {
    return { permitted: false, code: 'MANDATE_DURATION_LIMIT' };
  }
  if (
    mandate.permittedCounterpartyRefs.length > 0 &&
    !mandate.permittedCounterpartyRefs.includes(input.counterpartyRef)
  ) {
    return { permitted: false, code: 'MANDATE_COUNTERPARTY_DENIED' };
  }
  if (input.amountMinor > mandate.escalationThresholdMinor) {
    return { permitted: false, code: 'REQUIRES_ESCALATION' };
  }
  return { permitted: true };
}

export function delegationCannotExpandAuthority(input: {
  readonly parentMandate: CommercialMandate;
  readonly childLimitMinor: bigint;
}): boolean {
  return input.childLimitMinor <= input.parentMandate.aggregateSpendingLimitMinor;
}