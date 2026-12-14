import type { HeliosProductionRuleId } from '@solstice/strategy-lab';
import {
  HELIOS_PR_AI_RESEARCH_OVERLAY_V1,
  HELIOS_PR_CASH_SWEEP_V1,
  HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
  HELIOS_PR_EARNINGS_DRIFT_V1,
  HELIOS_PR_MULTI_ASSET_TREND_V1,
  HELIOS_PR_SECTOR_ROTATION_V1,
} from '@solstice/strategy-lab';

import type { MetaAllocationCandidateInput } from '../meta-allocator/types.ts';

/** Per-strategy capital caps in basis points of available sandbox cash. Meta allocator may narrow, never widen. */
export const PRODUCTION_RULE_CAPITAL_CAPS_BPS: Readonly<Record<HeliosProductionRuleId, number>> = Object.freeze({
  [HELIOS_PR_MULTI_ASSET_TREND_V1]: 2_500,
  [HELIOS_PR_SECTOR_ROTATION_V1]: 2_000,
  [HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1]: 1_500,
  [HELIOS_PR_CASH_SWEEP_V1]: 10_000,
  [HELIOS_PR_EARNINGS_DRIFT_V1]: 1_000,
  [HELIOS_PR_AI_RESEARCH_OVERLAY_V1]: 0,
});

export function cappedDeploymentMinor(input: {
  readonly strategyId: HeliosProductionRuleId;
  readonly availableCashMinor: bigint;
  readonly requestedMinor: bigint;
}): bigint {
  const capBps = PRODUCTION_RULE_CAPITAL_CAPS_BPS[input.strategyId] ?? 0;
  if (capBps <= 0) {
    return 0n;
  }
  const max = (input.availableCashMinor * BigInt(capBps)) / 10_000n;
  return input.requestedMinor <= max ? input.requestedMinor : max;
}

export function attachProductionRuleCapitalCap(
  candidate: MetaAllocationCandidateInput,
  strategyId: HeliosProductionRuleId,
  availableCashMinor: bigint,
): MetaAllocationCandidateInput {
  const requested = BigInt(candidate.estimatedDeploymentMinor);
  const capped = cappedDeploymentMinor({ strategyId, availableCashMinor, requestedMinor: requested });
  if (capped === requested) {
    return candidate;
  }
  return Object.freeze({
    ...candidate,
    estimatedDeploymentMinor: capped.toString(),
  });
}

export function productionRuleMetaAllocatorCandidates(
  base: readonly MetaAllocationCandidateInput[],
  strategyIds: readonly HeliosProductionRuleId[],
  availableCashMinor: bigint,
): readonly MetaAllocationCandidateInput[] {
  return Object.freeze(
    base.map((row) => {
      const match = strategyIds.find((id) => row.strategyCapsule.strategyId === id);
      if (!match) {
        return row;
      }
      return attachProductionRuleCapitalCap(row, match, availableCashMinor);
    }),
  );
}