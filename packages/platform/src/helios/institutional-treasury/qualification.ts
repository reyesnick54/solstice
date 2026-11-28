import { HELIOS_SFF3_016_BLOCKED, HELIOS_SFF3_016_QUALIFIED } from './taxonomy.ts';
import type { InstitutionalTreasuryRun } from './types.ts';

export type InstitutionalTreasuryQualification = {
  readonly marker: typeof HELIOS_SFF3_016_QUALIFIED | typeof HELIOS_SFF3_016_BLOCKED;
  readonly blockers: readonly string[];
};

export function assessInstitutionalTreasuryQualification(run: InstitutionalTreasuryRun): InstitutionalTreasuryQualification {
  const blockers: string[] = [];
  if (!run.state.simulationOnly) blockers.push('production_state_forbidden');
  if (!run.state.heliosMayNotMutateFinancialState) blockers.push('mutation_path_forbidden');
  if (run.recommendation?.grantsExecutionAuthority !== false && run.recommendation) {
    blockers.push('recommendation_must_not_grant_execution_authority');
  }
  if (run.fundingAlternatives.some((a) => a.route.priceClassification === 'UNAVAILABLE' && a.feasible)) {
    blockers.push('unavailable_price_marked_feasible');
  }
  for (const forecast of run.forecasts) {
    if (forecast.baselineMethod !== 'DETERMINISTIC_BASELINE') {
      blockers.push('baseline_missing');
      break;
    }
  }
  return Object.freeze({
    marker: blockers.length === 0 ? HELIOS_SFF3_016_QUALIFIED : HELIOS_SFF3_016_BLOCKED,
    blockers: Object.freeze([...blockers]),
  });
}