import type { FundingAlternative } from '../institutional-treasury/types.ts';
import { TREASURY_SCENARIO_KINDS } from './taxonomy.ts';
import type { TreasuryScenarioComparison } from './types.ts';

export function compareTreasuryScenarios(input: {
  readonly alternatives: readonly FundingAlternative[];
  readonly shortfallMinor: bigint;
  readonly currency: string;
}): readonly TreasuryScenarioComparison[] {
  const feasible = input.alternatives.filter((a) => a.feasible);
  const byCost = [...feasible].sort((a, b) => Number(a.estimatedCostMinor - b.estimatedCostMinor));
  const riskScore = (a: FundingAlternative) => a.route.fxSpreadBps + a.risks.length * 250;
  const byRisk = [...feasible].sort((a, b) => riskScore(a) - riskScore(b));

  const lowestCost = byCost[0];
  const lowestRisk = byRisk[0];
  const balanced = byCost.find((a) => riskScore(a) < 5000) ?? lowestCost;

  const base: TreasuryScenarioComparison[] = [
    Object.freeze({
      scenario: TREASURY_SCENARIO_KINDS.EXISTING_STRATEGY,
      estimatedCostMinor: input.shortfallMinor,
      estimatedRiskBps: 5000,
      liquidityPreservationBps: 7000,
      narrative: 'Maintain current buffers without new funding route',
    }),
  ];

  if (lowestCost) {
    base.push(
      Object.freeze({
        scenario: TREASURY_SCENARIO_KINDS.LOWEST_COST_ELIGIBLE,
        estimatedCostMinor: lowestCost.estimatedCostMinor,
        estimatedRiskBps: riskScore(lowestCost),
        liquidityPreservationBps: 6000,
        narrative: lowestCost.narrative,
      }),
    );
  }

  if (lowestRisk) {
    base.push(
      Object.freeze({
        scenario: TREASURY_SCENARIO_KINDS.LOWEST_RISK_ELIGIBLE,
        estimatedCostMinor: lowestRisk.estimatedCostMinor,
        estimatedRiskBps: riskScore(lowestRisk),
        liquidityPreservationBps: 8000,
        narrative: lowestRisk.narrative,
      }),
    );
  }

  base.push(
    Object.freeze({
      scenario: TREASURY_SCENARIO_KINDS.LIQUIDITY_PRESERVATION,
      estimatedCostMinor: input.shortfallMinor + 100_000n,
      estimatedRiskBps: 2500,
      liquidityPreservationBps: 9500,
      narrative: 'Prioritize buffer over cost minimization',
    }),
    Object.freeze({
      scenario: TREASURY_SCENARIO_KINDS.COUNTERPARTY_DIVERSIFICATION,
      estimatedCostMinor: input.shortfallMinor + 50_000n,
      estimatedRiskBps: 3500,
      liquidityPreservationBps: 7500,
      narrative: 'Spread funding across providers to reduce concentration',
    }),
  );

  if (balanced) {
    base.push(
      Object.freeze({
        scenario: TREASURY_SCENARIO_KINDS.INSTITUTION_BALANCED,
        estimatedCostMinor: balanced.estimatedCostMinor,
        estimatedRiskBps: riskScore(balanced),
        liquidityPreservationBps: 7200,
        narrative: `Institution-approved balanced path via ${balanced.route.routeId}`,
      }),
    );
  }

  return Object.freeze(base);
}