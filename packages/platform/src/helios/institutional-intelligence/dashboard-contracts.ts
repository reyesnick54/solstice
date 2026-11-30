import type { InstitutionalIntelligenceContext, InstitutionalFinancialRecommendation } from './types.ts';
import type { InstitutionalTreasuryRun } from '../institutional-treasury/types.ts';

export type InstitutionalIntelligenceDashboard = {
  readonly schemaVersion: 'helios-atlas-institutional-dashboard-v1';
  readonly institutionId: string;
  readonly asOf: string;
  readonly financialStateSummary: readonly {
    readonly currency: string;
    readonly verifiedAvailableMinor: string;
    readonly reservedMinor: string;
  }[];
  readonly treasuryPosition: readonly {
    readonly currency: string;
    readonly netExposureMinor: string;
  }[];
  readonly forecastObligations: readonly {
    readonly obligationRef: string;
    readonly currency: string;
    readonly amountMinor: string;
    readonly dueAt: string;
  }[];
  readonly liquidityForecasts: readonly {
    readonly currency: string;
    readonly horizon: string;
    readonly pointEstimateMinor: string;
    readonly confidenceBps: number;
  }[];
  readonly exposureWarnings: readonly string[];
  readonly settlementAlternatives: readonly string[];
  readonly proposedActions: readonly {
    readonly recommendationId: string;
    readonly proposedAction: string;
    readonly approvalStatus: 'PENDING' | 'SELECTED' | 'REJECTED';
  }[];
  readonly recommendationExplanations: readonly {
    readonly recommendationId: string;
    readonly assumptions: readonly { readonly key: string; readonly value: string }[];
    readonly uncertainty: string;
  }[];
  readonly modelPerformance: readonly {
    readonly modelId: string;
    readonly baselineErrorBps: number;
    readonly beatsBaseline: boolean;
  }[];
};

export function buildInstitutionalIntelligenceDashboard(input: {
  readonly context: InstitutionalIntelligenceContext;
  readonly treasuryRun: InstitutionalTreasuryRun;
  readonly recommendations: readonly InstitutionalFinancialRecommendation[];
  readonly preferredId: string | null;
}): InstitutionalIntelligenceDashboard {
  const warnings: string[] = [];
  for (const cp of input.context.counterpartyExposure) {
    if (cp.exposureMinor > cp.limitMinor / 2n) {
      warnings.push(`Counterparty ${cp.counterpartyRef} above 50% limit`);
    }
  }
  if (input.treasuryRun.shortfallDetected) {
    warnings.push(`Liquidity shortfall in ${input.treasuryRun.shortfallCurrencies.join(', ')}`);
  }

  return Object.freeze({
    schemaVersion: 'helios-atlas-institutional-dashboard-v1',
    institutionId: input.context.institutionId,
    asOf: input.context.assembledAt,
    financialStateSummary: Object.freeze(
      input.treasuryRun.state.accounts.map((a) =>
        Object.freeze({
          currency: a.currency,
          verifiedAvailableMinor: String(a.verifiedAvailableMinor),
          reservedMinor: String(a.reservedMinor),
        }),
      ),
    ),
    treasuryPosition: Object.freeze(
      input.context.currencyExposure.map((c) =>
        Object.freeze({
          currency: c.currency,
          netExposureMinor: String(c.netExposureMinor),
        }),
      ),
    ),
    forecastObligations: Object.freeze(
      input.context.treasuryObligations.map((o) =>
        Object.freeze({
          obligationRef: o.obligationRef,
          currency: o.currency,
          amountMinor: String(o.amountMinor),
          dueAt: o.dueAt,
        }),
      ),
    ),
    liquidityForecasts: Object.freeze(
      input.treasuryRun.forecasts.map((f) =>
        Object.freeze({
          currency: f.currency,
          horizon: f.horizon,
          pointEstimateMinor: String(f.uncertainty.pointEstimateMinor),
          confidenceBps: f.uncertainty.confidenceBps,
        }),
      ),
    ),
    exposureWarnings: Object.freeze(warnings),
    settlementAlternatives: Object.freeze(
      input.treasuryRun.fundingAlternatives.map((a) => a.narrative ?? a.route.routeId),
    ),
    proposedActions: Object.freeze(
      input.recommendations.map((r) =>
        Object.freeze({
          recommendationId: r.recommendationId,
          proposedAction: r.proposedAction,
          approvalStatus:
            input.preferredId === r.recommendationId ? ('SELECTED' as const) : ('PENDING' as const),
        }),
      ),
    ),
    recommendationExplanations: Object.freeze(
      input.recommendations.map((r) =>
        Object.freeze({
          recommendationId: r.recommendationId,
          assumptions: Object.freeze([...r.assumptions]),
          uncertainty: r.supportingEvidence.knownUncertainty,
        }),
      ),
    ),
    modelPerformance: Object.freeze([
      Object.freeze({
        modelId: 'helios.atlas.institutional-treasury.forecast.v1',
        baselineErrorBps: input.treasuryRun.performance.baselineReferenceErrorBps,
        beatsBaseline: input.treasuryRun.forecasts.some((f) => f.beatsBaseline),
      }),
    ]),
  });
}