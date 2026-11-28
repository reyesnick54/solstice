import type { CashFlowForecast } from './types.ts';

export type StrategyLabTreasuryQualificationInput = {
  readonly methodId: string;
  readonly shadowCompleted: boolean;
  readonly beatsBaseline: boolean;
  readonly outOfSample: boolean;
  readonly humanReview: boolean;
};

export type StrategyLabTreasuryQualificationResult = {
  readonly qualified: boolean;
  readonly methodId: string;
  readonly blockers: readonly string[];
};

export function qualifyInstitutionalTreasuryMethod(
  input: StrategyLabTreasuryQualificationInput,
): StrategyLabTreasuryQualificationResult {
  const blockers: string[] = [];
  if (!input.shadowCompleted) blockers.push('shadow_run_incomplete');
  if (!input.beatsBaseline) blockers.push('does_not_beat_deterministic_baseline');
  if (!input.outOfSample) blockers.push('missing_out_of_sample');
  if (!input.humanReview) blockers.push('human_review_required');
  return Object.freeze({
    qualified: blockers.length === 0,
    methodId: input.methodId,
    blockers: Object.freeze([...blockers]),
  });
}

export function summarizeForecastQualification(forecasts: readonly CashFlowForecast[]): {
  readonly beatsBaseline: boolean;
  readonly methodId: string;
} {
  const beats = forecasts.every((f) => f.beatsBaseline || f.method === 'DETERMINISTIC_BASELINE');
  return Object.freeze({
    beatsBaseline: beats,
    methodId: 'helios.atlas.institutional-treasury.forecast.v1',
  });
}