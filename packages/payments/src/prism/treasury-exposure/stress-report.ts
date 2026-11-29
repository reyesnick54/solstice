import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../../domain/src/time.ts';
import type {
  AggregatedExposure,
  HeliosMitigationRecommendation,
  LimitBreach,
  StressScenarioRun,
  TreasuryStressReport,
} from './types.ts';

export function buildTreasuryStressReport(input: {
  readonly run: StressScenarioRun;
  readonly aggregated: AggregatedExposure;
  readonly mitigations: readonly HeliosMitigationRecommendation[];
  readonly generatedAt: UtcInstant;
}): TreasuryStressReport {
  const { run, aggregated, mitigations } = input;
  return Object.freeze({
    reportId: `tsr:${randomUUID()}`,
    scenarioIdentifier: run.scenario.scenarioId,
    inputAssumptions: Object.freeze([...run.scenario.assumptions, ...run.limitations]),
    initialExposure: aggregated,
    projectedLossesMinor: run.projectedLossesMinor,
    fundingShortfallsMinor: run.fundingShortfallMinor,
    affectedSettlementObligationsMinor: run.obligationProjection.requiredFiatFundingMinor,
    nativeMarketLiquidityEffects: `Native coverage ratioBps=${run.nativeLiquidityCoverage.ratioBps ?? 'n/a'}`,
    counterpartyImpacts: Object.freeze([]),
    policyBreaches: Object.freeze([...run.policyBreaches]),
    recommendedMitigations: Object.freeze([...mitigations]),
    confidenceBps: run.confidenceBps,
    limitations: Object.freeze([...run.limitations]),
    evidenceRefs: Object.freeze([...run.evidenceRefs]),
  });
}