import type { CapitalAdequacySnapshot } from './types.ts';

export function assessCapitalAdequacy(input: {
  readonly lossBudgetMinor: bigint;
  readonly stressedLossesMinor: bigint;
}): CapitalAdequacySnapshot {
  const utilized = input.stressedLossesMinor > input.lossBudgetMinor ? input.lossBudgetMinor : input.stressedLossesMinor;
  const remaining = input.lossBudgetMinor - utilized;
  return Object.freeze({
    lossBudgetMinor: input.lossBudgetMinor,
    utilizedLossMinor: utilized,
    remainingLossBudgetMinor: remaining >= 0n ? remaining : 0n,
    regulatoryCapitalClaim: false,
    internalRiskToolOnly: true,
  });
}