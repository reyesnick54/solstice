import { STRESS_SCENARIO_KINDS } from './taxonomy.ts';
import type { ExposureLimitEntry, ReverseStressFinding, StressScenarioRun } from './types.ts';

const FACTOR_GRID = Object.freeze([
  Object.freeze({ demandMult: 2, liquidityDeclineBps: 2500, providerFail: false, reversals: false }),
  Object.freeze({ demandMult: 3, liquidityDeclineBps: 5000, providerFail: true, reversals: false }),
  Object.freeze({ demandMult: 5, liquidityDeclineBps: 9000, providerFail: true, reversals: true }),
]);

export function runReverseStressTest(input: {
  readonly runs: readonly StressScenarioRun[];
  readonly limits: readonly ExposureLimitEntry[];
}): readonly ReverseStressFinding[] {
  const findings: ReverseStressFinding[] = [];
  const breachedRuns = input.runs.filter(
    (r) => r.fundingShortfallMinor > 0n || r.policyBreaches.length > 0,
  );

  for (const run of breachedRuns) {
    findings.push(
      Object.freeze({
        findingId: `reverse:${run.runId}`,
        breachedLimitIds: Object.freeze(run.policyBreaches.map((b) => b.limitId)),
        modeledFundingShortfallMinor: run.fundingShortfallMinor,
        factorCombination: Object.freeze([
          run.scenario.kind,
          `shortfall=${run.fundingShortfallMinor}`,
          `losses=${run.projectedLossesMinor}`,
        ]),
      }),
    );
  }

  const composite = input.runs.find((r) => r.scenario.kind === STRESS_SCENARIO_KINDS.COMBINED_MARKET_INFRA_STRESS);
  if (composite) {
    for (const grid of FACTOR_GRID) {
      const stressedShortfall =
        composite.fundingShortfallMinor +
        BigInt(grid.demandMult) * 1_000_00n +
        BigInt(grid.liquidityDeclineBps) * 10n;
      for (const limit of input.limits) {
        if (stressedShortfall > limit.suspensionThresholdMinor) {
          findings.push(
            Object.freeze({
              findingId: `reverse:grid:${limit.limitId}:${grid.demandMult}`,
              breachedLimitIds: Object.freeze([limit.limitId]),
              modeledFundingShortfallMinor: stressedShortfall,
              factorCombination: Object.freeze([
                `demandMult=${grid.demandMult}`,
                `liquidityDeclineBps=${grid.liquidityDeclineBps}`,
                `providerFail=${grid.providerFail}`,
                `reversals=${grid.reversals}`,
              ]),
            }),
          );
        }
      }
    }
  }

  return Object.freeze(findings);
}