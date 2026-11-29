import type { InstitutionalIntelligenceRun } from './types.ts';
import { HELIOS_SFF3_051_BLOCKED, HELIOS_SFF3_051_QUALIFIED } from './taxonomy.ts';

export type InstitutionalIntelligenceQualification = {
  readonly marker: typeof HELIOS_SFF3_051_QUALIFIED | typeof HELIOS_SFF3_051_BLOCKED;
  readonly blockers: readonly string[];
};

export function assessInstitutionalIntelligenceQualification(
  run: InstitutionalIntelligenceRun,
): InstitutionalIntelligenceQualification {
  const blockers: string[] = [];
  if (!run.context.simulationOnly) {
    blockers.push('not_simulation_only');
  }
  if (run.treasuryRun.recommendation?.grantsExecutionAuthority) {
    blockers.push('treasury_recommendation_grants_ea');
  }
  if (run.preferredRecommendation?.grantsExecutionAuthority) {
    blockers.push('preferred_recommendation_grants_ea');
  }
  if (run.preferredRecommendation && !run.preferredRecommendation.intentCandidate) {
    blockers.push('missing_intent_candidate');
  }
  if (!run.treasuryRun.shortfallDetected && run.preferredRecommendation) {
    blockers.push('unexpected_recommendation_without_shortfall');
  }
  if (run.treasuryRun.shortfallDetected && run.competingRecommendations.length < 1) {
    blockers.push('missing_competing_recommendations');
  }
  if (run.treasuryRun.shortfallDetected && !run.preferredRecommendation) {
    blockers.push('missing_preferred_recommendation');
  }

  return Object.freeze({
    marker: blockers.length === 0 ? HELIOS_SFF3_051_QUALIFIED : HELIOS_SFF3_051_BLOCKED,
    blockers: Object.freeze([...blockers]),
  });
}