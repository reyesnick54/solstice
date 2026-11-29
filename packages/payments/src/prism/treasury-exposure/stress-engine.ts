import { randomUUID } from 'node:crypto';

import { evaluateExposureAgainstLimits, effectiveExposureLimit } from './limits.ts';
import { computeFiatSettlementCoverage, computeNativeLiquidityCoverage } from './metrics.ts';
import { modelScenarioObligations, type BaselineObligations } from './obligations.ts';
import {
  DEFAULT_PRISM_STRESS_SCENARIOS,
  stressDemandMultiplier,
  stressLiquidityDeclineBps,
  stressPriceShockBps,
} from './scenarios.ts';
import type {
  AggregatedExposure,
  ExposureLimitEntry,
  SegregatedCustomerObligations,
  StressScenarioDefinition,
  StressScenarioRun,
  TreasuryExposureState,
} from './types.ts';

export function runPrismStressScenario(input: {
  readonly scenario: StressScenarioDefinition;
  readonly state: TreasuryExposureState;
  readonly customer: SegregatedCustomerObligations;
  readonly aggregated: AggregatedExposure;
  readonly baselineObligations: BaselineObligations;
  readonly eligibleNativeLiquidityFiatMinor: bigint;
  readonly baselineNativeSaleDemandFiatMinor: bigint;
  readonly limits: readonly ExposureLimitEntry[];
  readonly generatedAt: import('./types.ts').PrismUtcInstant;
  readonly evidenceRefs?: readonly string[];
}): StressScenarioRun {
  const priceShock = stressPriceShockBps(input.scenario.kind);
  const liqDecline = stressLiquidityDeclineBps(input.scenario.kind);
  const demandMult = stressDemandMultiplier(input.scenario.kind);
  const demand = input.baselineNativeSaleDemandFiatMinor * BigInt(demandMult);

  const obligations = modelScenarioObligations(input.baselineObligations, input.scenario.kind, priceShock);
  const nativeCov = computeNativeLiquidityCoverage({
    eligibleExecutableFiatSideMinor: input.eligibleNativeLiquidityFiatMinor,
    projectedNativeSaleDemandFiatMinor: demand,
    stressLiquidityDeclineBps: liqDecline,
  });
  const fiatCov = computeFiatSettlementCoverage({
    state: input.state,
    customer: input.customer,
    modeledObligationsMinor: obligations.requiredFiatFundingMinor,
  });

  const registry = new Map(input.limits.map((l) => [l.limitId, l] as const));
  const breaches = input.limits.flatMap((limit) =>
    evaluateExposureAgainstLimits({
      measuredMinor: input.aggregated.totalCorporateMinor + obligations.marketMakerLossesMinor,
      limit: effectiveExposureLimit(limit, registry),
      registry,
      at: input.generatedAt,
    }),
  );

  const available =
    input.state.availableCorporateCashMinor -
    input.state.reservedCorporateCashMinor -
    obligations.requiredFiatFundingMinor;
  const fundingShortfall = available < 0n ? -available : 0n;
  const projectedLosses = obligations.marketMakerLossesMinor + obligations.recoveryCostsMinor;

  return Object.freeze({
    runId: `stress-run:${randomUUID()}`,
    scenario: input.scenario,
    initialExposure: input.aggregated,
    projectedLossesMinor: projectedLosses,
    fundingShortfallMinor: fundingShortfall,
    obligationProjection: obligations,
    nativeLiquidityCoverage: nativeCov,
    fiatSettlementCoverage: fiatCov,
    policyBreaches: Object.freeze(breaches),
    confidenceBps: 7000,
    limitations: Object.freeze([
      'Sandbox fixture inputs only',
      'Does not activate live providers or flip LIVE_* flags',
      'Not regulatory capital or LCR attestation',
    ]),
    evidenceRefs: Object.freeze(input.evidenceRefs ?? []),
    generatedAt: input.generatedAt,
  });
}

export type PrismStressSuiteInput = Omit<Parameters<typeof runPrismStressScenario>[0], 'scenario'> & {
  readonly scenarios?: readonly StressScenarioDefinition[];
};

export function runPrismStressSuite(input: PrismStressSuiteInput): readonly StressScenarioRun[] {
  const scenarios = input.scenarios ?? DEFAULT_PRISM_STRESS_SCENARIOS;
  return Object.freeze(scenarios.map((scenario) => runPrismStressScenario({ ...input, scenario })));
}