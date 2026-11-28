import type { InstitutionalTreasuryRun, TreasuryDashboardPanel } from './types.ts';

export function buildTreasuryDashboard(run: InstitutionalTreasuryRun): readonly TreasuryDashboardPanel[] {
  const panels: TreasuryDashboardPanel[] = [
    Object.freeze({
      title: 'Liquidity position',
      narrative: 'Verified available balances and reservations by currency from authenticated simulation fixtures.',
      metrics: Object.freeze(
        run.state.currencyExposure.map((row) =>
          Object.freeze({
            label: row.currency,
            value: `available=${row.verifiedAvailableMinor} reserved=${row.reservedMinor}`,
          }),
        ),
      ),
      evidenceRefs: Object.freeze(run.state.accounts.map((a) => a.evidenceRef)),
    }),
    Object.freeze({
      title: 'Forecast quality vs baseline',
      narrative: 'Model errors are compared to deterministic scheduled-obligation baselines; no fabricated accuracy.',
      metrics: Object.freeze(
        run.forecasts.map((f) =>
          Object.freeze({
            label: `${f.currency}/${f.horizon}`,
            value: `model=${f.modelErrorBps}bps baseline=${f.baselineErrorBps}bps beats=${f.beatsBaseline}`,
          }),
        ),
      ),
      evidenceRefs: Object.freeze(run.forecasts.flatMap((f) => [...f.sourceEvidenceRefs])),
    }),
    Object.freeze({
      title: 'Shortfall and funding alternatives',
      narrative: run.shortfallDetected
        ? 'Anticipated liquidity shortfall with ranked feasible funding routes.'
        : 'No shortfall detected in the evaluated horizon.',
      metrics: Object.freeze([
        Object.freeze({
          label: 'shortfall_currencies',
          value: run.shortfallCurrencies.join(',') || 'none',
        }),
        Object.freeze({
          label: 'feasible_alternatives',
          value: String(run.fundingAlternatives.filter((a) => a.feasible).length),
        }),
      ]),
      evidenceRefs: Object.freeze(run.recommendation?.evidenceRefs ?? []),
    }),
  ];

  if (run.recommendation) {
    panels.push(
      Object.freeze({
        title: 'Treasury recommendation',
        narrative: `${run.recommendation.proposedAction} (Helios cannot execute; authorization required).`,
        metrics: Object.freeze([
          Object.freeze({ label: 'benefit_minor', value: run.recommendation.expectedBenefitMinor.toString() }),
          Object.freeze({ label: 'cost_minor', value: run.recommendation.estimatedCostsMinor.toString() }),
          Object.freeze({ label: 'confidence_bps', value: String(run.recommendation.confidenceBps) }),
        ]),
        evidenceRefs: Object.freeze([...run.recommendation.evidenceRefs]),
      }),
    );
  }

  return Object.freeze(panels);
}