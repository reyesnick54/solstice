import type { InstitutionalAccountFinancialView } from './types.ts';

export type EligibleFundingInput = {
  readonly view: InstitutionalAccountFinancialView;
  readonly pendingReservationMinor: bigint;
  readonly verifiedSpendingCaps: readonly bigint[];
  readonly requestedAmountMinor: bigint;
};

export type EligibleFundingResult = {
  readonly spendableBaseMinor: bigint;
  readonly verifiedEligibleMinor: bigint;
  readonly appliedRestrictionKinds: readonly string[];
};

function minPositive(values: readonly bigint[]): bigint {
  if (values.length === 0) {
    return 0n;
  }
  let min = values[0]!;
  for (const v of values) {
    if (v < min) {
      min = v;
    }
  }
  return min < 0n ? 0n : min;
}

/**
 * Conservative eligible-funding calculation.
 * Respects whether provider available balance already includes holds.
 */
export function computeVerifiedEligibleAmount(input: EligibleFundingInput): EligibleFundingResult {
  let spendableBase = input.view.verifiedAvailableMinor;

  if (!input.view.availableAlreadyIncludesHolds) {
    spendableBase -= input.view.restrictedMinor;
  }

  spendableBase -= input.pendingReservationMinor;
  if (spendableBase < 0n) {
    spendableBase = 0n;
  }

  if (!input.view.allowUnsettledAsAvailable) {
    // Unsettled inbound never counts unless funding policy explicitly authorizes it.
    // spendableBase already excludes unsettled by construction of verifiedAvailableMinor.
  }

  const caps = [spendableBase, ...input.verifiedSpendingCaps];
  const bound = minPositive(caps);
  const verifiedEligible = input.requestedAmountMinor < bound ? input.requestedAmountMinor : bound;

  return Object.freeze({
    spendableBaseMinor: spendableBase,
    verifiedEligibleMinor: verifiedEligible < 0n ? 0n : verifiedEligible,
    appliedRestrictionKinds: Object.freeze(
      input.verifiedSpendingCaps.length > 0 ? ['VERIFIED_FINANCIAL_CAP', ...caps.map((_, i) => `CAP_${i}`)] : [],
    ),
  });
}