import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { ReferenceRateLookup } from './fx-limits.ts';
import { evaluateInstitutionalPolicy } from './evaluate.ts';
import type {
  CompiledInstitutionalPolicy,
  InstitutionalPolicyEvaluationResult,
  InstitutionalTransactionFacts,
} from './types.ts';

/**
 * Policy simulation never issues Execution Authority or posts journals.
 */
export function simulateInstitutionalPolicy(input: {
  readonly compiled: CompiledInstitutionalPolicy;
  readonly facts: InstitutionalTransactionFacts;
  readonly at: UtcInstant;
  readonly rates?: ReferenceRateLookup;
  readonly historicalSpend?: ReadonlyMap<string, bigint>;
}): InstitutionalPolicyEvaluationResult {
  const enriched: InstitutionalTransactionFacts = Object.freeze({
    ...input.facts,
    dailySpentMinorUnits:
      input.historicalSpend?.get(input.facts.currency) ?? input.facts.dailySpentMinorUnits ?? 0n,
  });
  return evaluateInstitutionalPolicy({
    compiled: input.compiled,
    facts: enriched,
    at: input.at,
    simulation: true,
    ...(input.rates !== undefined ? { rates: input.rates } : {}),
  });
}

export function simulateVersusExecutionSeparation(
  simulationResult: InstitutionalPolicyEvaluationResult,
): { readonly safe: boolean; readonly reason: string | null } {
  if (!simulationResult.simulation) {
    return Object.freeze({ safe: false, reason: 'simulation flag must be set' });
  }
  if (simulationResult.reasonCodes.includes('IMPC_SIMULATION_ONLY')) {
    return Object.freeze({ safe: true, reason: null });
  }
  return Object.freeze({ safe: false, reason: 'missing IMPC_SIMULATION_ONLY marker' });
}