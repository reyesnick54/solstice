import { aggregateTreasuryExposures, buildTreasuryExposureStateFromLines } from './aggregation.ts';
import { assessCapitalAdequacy } from './capital-monitor.ts';
import { concentrationFromExposureLines } from './concentration.ts';
import { buildTreasuryRiskDashboard } from './dashboard.ts';
import { evaluateExposureAgainstLimits, measuredExposureMinorForLimit } from './limits.ts';
import { computeFiatSettlementCoverage, computeNativeLiquidityCoverage } from './metrics.ts';
import { buildHeliosMitigations } from './helios-mitigations.ts';
import { CONCENTRATION_DIMENSIONS, EXPOSURE_CATEGORIES } from './taxonomy.ts';
import { runPrismStressSuite } from './stress-engine.ts';
import { buildTreasuryStressReport } from './stress-report.ts';
import { deriveTreasuryRiskState, scopeRiskState } from './risk-states.ts';
import { runReverseStressTest } from './reverse-stress.ts';
import { TreasuryExposureSnapshotStore } from './snapshots.ts';
import type {
  ExposureLimitEntry,
  HeliosInstitutionalForecastPort,
  RawExposureLine,
  SegregatedCustomerObligations,
  TreasuryStressReport,
} from './types.ts';
import type { BaselineObligations } from './obligations.ts';
import { mergeHeliosForecasts } from './forecast-bridge.ts';

export type PrismTreasuryExposureEngineInput = {
  readonly lines: readonly RawExposureLine[];
  readonly customer: SegregatedCustomerObligations;
  readonly limits: readonly ExposureLimitEntry[];
  readonly baselineObligations: BaselineObligations;
  readonly eligibleNativeLiquidityFiatMinor: bigint;
  readonly baselineNativeSaleDemandFiatMinor: bigint;
  readonly lossBudgetMinor: bigint;
  readonly asOf: import('./types.ts').PrismUtcInstant;
  readonly evidenceFreshnessMs: number;
  readonly heliosForecastPort?: HeliosInstitutionalForecastPort;
  readonly mitigationExpiresAt: import('./types.ts').PrismUtcInstant;
};

export type PrismTreasuryExposureEngineRun = {
  readonly dashboard: ReturnType<typeof buildTreasuryRiskDashboard>;
  readonly stressReports: readonly TreasuryStressReport[];
  readonly reverseStressFindings: ReturnType<typeof runReverseStressTest>;
  readonly capitalAdequacy: ReturnType<typeof assessCapitalAdequacy>;
  readonly snapshot: ReturnType<TreasuryExposureSnapshotStore['seal']>;
  readonly cashFlowForecasts: ReturnType<typeof mergeHeliosForecasts> | null;
};

export class PrismTreasuryExposureEngine {
  private readonly snapshotStore = new TreasuryExposureSnapshotStore();

  run(input: PrismTreasuryExposureEngineInput): PrismTreasuryExposureEngineRun {
    const aggregated = aggregateTreasuryExposures(input.lines);
    const legalEntityId = input.customer.legalEntityId;
    const currency = input.customer.currency;

    const corporate = buildTreasuryExposureStateFromLines({
      legalEntityId,
      currency,
      asOf: input.asOf,
      lines: input.lines,
      customerSegregatedObligationsMinor:
        input.customer.pendingPayoutsMinor +
        input.customer.unsettledExchangeMinor +
        input.customer.custodySegregatedMinor,
      evidenceFreshnessMs: input.evidenceFreshnessMs,
    });

    const nativeCov = computeNativeLiquidityCoverage({
      eligibleExecutableFiatSideMinor: input.eligibleNativeLiquidityFiatMinor,
      projectedNativeSaleDemandFiatMinor: input.baselineNativeSaleDemandFiatMinor,
    });
    const fiatCov = computeFiatSettlementCoverage({
      state: corporate,
      customer: input.customer,
      modeledObligationsMinor: input.baselineObligations.corporateTreasuryObligationsMinor,
    });

    const concentration = concentrationFromExposureLines(input.lines, (line) => {
      if (line.category === EXPOSURE_CATEGORIES.EXTERNAL_STABLECOIN_PROVIDER) {
        return {
          dimension: CONCENTRATION_DIMENSIONS.STABLECOIN_ISSUER,
          bucketId: line.sourceRef,
          currency: line.currency,
          exposureMinor: line.exposureMinor,
        };
      }
      if (line.category === EXPOSURE_CATEGORIES.FIAT_ACCOUNT) {
        return {
          dimension: CONCENTRATION_DIMENSIONS.BANK,
          bucketId: line.sourceRef,
          currency: line.currency,
          exposureMinor: line.exposureMinor,
        };
      }
      return null;
    });

    const stressRuns = runPrismStressSuite({
      state: corporate,
      customer: input.customer,
      aggregated,
      baselineObligations: input.baselineObligations,
      eligibleNativeLiquidityFiatMinor: input.eligibleNativeLiquidityFiatMinor,
      baselineNativeSaleDemandFiatMinor: input.baselineNativeSaleDemandFiatMinor,
      limits: input.limits,
      generatedAt: input.asOf,
    });

    const registry = new Map(input.limits.map((l) => [l.limitId, l] as const));
    const breached = input.limits.flatMap((limit) =>
      evaluateExposureAgainstLimits({
        measuredMinor: measuredExposureMinorForLimit(aggregated, limit),
        limit,
        registry,
        at: input.asOf,
      }),
    );

    const riskState = deriveTreasuryRiskState({ breaches: breached, runs: stressRuns, legalEntityId, asOf: input.asOf });
    const riskStates = scopeRiskState({
      state: riskState,
      legalEntityId,
      asOf: input.asOf,
      breaches: breached,
      runs: stressRuns,
    });
    const mitigations = buildHeliosMitigations({
      runs: stressRuns,
      breaches: breached,
      riskState,
      expiresAt: input.mitigationExpiresAt,
    });

    const dashboard = buildTreasuryRiskDashboard({
      asOf: input.asOf,
      corporateTreasury: corporate,
      segregatedCustomerObligations: input.customer,
      nativeLiquidityCoverage: nativeCov,
      fiatSettlementCoverage: fiatCov,
      concentration,
      stressOutcomes: stressRuns,
      breachedLimits: breached,
      pendingMitigations: mitigations,
      riskStates,
    });

    const stressReports = stressRuns.map((run) =>
      buildTreasuryStressReport({ run, aggregated, mitigations, generatedAt: input.asOf }),
    );
    const reverseStressFindings = runReverseStressTest({ runs: stressRuns, limits: input.limits });
    const maxLoss = stressRuns.reduce((m, r) => (r.projectedLossesMinor > m ? r.projectedLossesMinor : m), 0n);
    const capitalAdequacy = assessCapitalAdequacy({
      lossBudgetMinor: input.lossBudgetMinor,
      stressedLossesMinor: maxLoss,
    });

    const snapshot = this.snapshotStore.seal({ dashboard, sealedAt: input.asOf });
    const cashFlowForecasts = input.heliosForecastPort
      ? mergeHeliosForecasts(input.heliosForecastPort, { legalEntityId, currency })
      : null;

    return Object.freeze({
      dashboard,
      stressReports,
      reverseStressFindings,
      capitalAdequacy,
      snapshot,
      cashFlowForecasts,
    });
  }

  historicalSnapshots(): readonly ReturnType<TreasuryExposureSnapshotStore['seal']>[] {
    return this.snapshotStore.list();
  }
}