import type { UtcInstant } from '../../../domain/src/time.ts';
import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { CustomerWithdrawalTransparencyView } from './types.ts';

export type BuildTransparencyInput = {
  readonly accountRef: string;
  readonly currency: CurrencyCode;
  readonly availableFiatBalanceMinor: bigint;
  readonly restrictedFundsMinor: bigint;
  readonly pendingSaleProceedsMinor: bigint;
  readonly pendingWithdrawalsMinor: bigint;
  readonly verificationRequired: readonly string[];
  readonly expectedSettlementTiming: string;
  readonly applicableFeesMinor: bigint;
  readonly withdrawalExceptionStatus: string | null;
  readonly generatedAt: UtcInstant;
};

export function buildCustomerWithdrawalTransparencyView(
  input: BuildTransparencyInput,
): CustomerWithdrawalTransparencyView {
  return Object.freeze({
    accountRef: input.accountRef,
    currency: input.currency,
    availableFiatBalanceMinor: input.availableFiatBalanceMinor,
    restrictedFundsMinor: input.restrictedFundsMinor,
    pendingSaleProceedsMinor: input.pendingSaleProceedsMinor,
    pendingWithdrawalsMinor: input.pendingWithdrawalsMinor,
    verificationRequired: Object.freeze([...input.verificationRequired]),
    expectedSettlementTiming: input.expectedSettlementTiming,
    applicableFeesMinor: input.applicableFeesMinor,
    withdrawalExceptionStatus: input.withdrawalExceptionStatus,
    generatedAt: input.generatedAt,
  });
}