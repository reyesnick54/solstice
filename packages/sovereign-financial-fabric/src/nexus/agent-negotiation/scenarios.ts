import { runGpuComputeNegotiationSimulation } from './engine.ts';
import { runAdversarialNegotiationScenarios } from './adversarial.ts';
import { NEGOTIATION_SIMULATION_POSTURE } from './constants.ts';
import { agentNegotiationCannotMoveFinancialAssets } from './boundaries.ts';

export type NegotiationScenarioResult = {
  readonly scenario: string;
  readonly passed: boolean;
  readonly detail: string;
};

export function runNegotiationSimulationScenarios(): readonly NegotiationScenarioResult[] {
  const results: NegotiationScenarioResult[] = [];
  const sim = runGpuComputeNegotiationSimulation();

  results.push({
    scenario: 'gpu_discover_five_providers',
    passed: sim.discoveredProviders === 5,
    detail: 'Five eligible GPU providers discovered',
  });

  results.push({
    scenario: 'gpu_collect_verified_quotes',
    passed: sim.verifiedQuotes === 5,
    detail: 'Structured quotations verified',
  });

  results.push({
    scenario: 'gpu_select_within_budget',
    passed: sim.selected !== null && sim.selected.quote.priceMinor <= 50_000_00n,
    detail: 'Preferred offer within permitted budget',
  });

  results.push({
    scenario: 'gpu_explainable_recommendation',
    passed: sim.recommendation.includes('non-binding') || sim.recommendation.includes('Non-binding') || sim.recommendation.toLowerCase().includes('independent'),
    detail: 'Commercial recommendation is explainable',
  });

  results.push({
    scenario: 'gpu_proposed_pei_agreement',
    passed: sim.peiMaterial !== null && sim.peiMaterial.termsCommitment.length > 0,
    detail: 'Proposed signed agreement material via PEI bridge',
  });

  results.push({
    scenario: 'gpu_requires_independent_authorization',
    passed: sim.requiresAuthorization === true,
    detail: 'Financial authorization remains independent',
  });

  results.push({
    scenario: 'simulation_posture',
    passed:
      NEGOTIATION_SIMULATION_POSTURE.mayIssueExecutionAuthority === false &&
      agentNegotiationCannotMoveFinancialAssets('PROPOSED_ACCEPTANCE'),
    detail: 'Negotiation cannot directly move financial assets',
  });

  results.push({
    scenario: 'adversarial_suite',
    passed: runAdversarialNegotiationScenarios().every((row) => row.passed),
    detail: 'Adversarial negotiation controls',
  });

  return Object.freeze(results);
}