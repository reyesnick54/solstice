import type { UtcInstant } from '../../../../domain/src/time.ts';
import { evaluateExposureAgainstLimits } from './limits.ts';
import type { ExposureLimitEntry, PreExecutionExposureDecision, PreExecutionExposureInput } from './types.ts';

export function evaluatePreExecutionExposure(
  input: PreExecutionExposureInput,
  at: UtcInstant,
): PreExecutionExposureDecision {
  const registry = new Map<string, ExposureLimitEntry>();
  for (const limit of input.limits) {
    registry.set(limit.limitId, limit);
  }

  const effectiveAfter =
    input.currentVerifiedExposureMinor +
    input.proposedIncrementalMinor +
    input.existingReservationsMinor +
    input.potentialReversalExposureMinor;

  const headroom =
    input.availableApprovedCapitalMinor -
    input.expectedSettlementObligationsMinor -
    input.requiredRiskBufferMinor;
  const reasons: string[] = [];
  const breached: import('./types.ts').LimitBreach[] = [];

  if (effectiveAfter > headroom) {
    reasons.push('proposed exposure exceeds available approved capital after reservations and obligations');
  }

  for (const limit of input.limits) {
    if (limit.legalEntityId !== input.legalEntityId && limit.exposureCategory !== 'PLATFORM_AGGREGATE') {
      continue;
    }
    breached.push(...evaluateExposureAgainstLimits({ measuredMinor: effectiveAfter, limit, registry, at }));
  }

  const allowed = reasons.length === 0 && breached.every((b) => b.thresholdKind === 'WARNING');

  return Object.freeze({
    allowed,
    reasons: Object.freeze(reasons),
    breachedLimits: Object.freeze(breached),
    effectiveExposureAfterMinor: effectiveAfter,
    hierarchicalLimitsApplied: true,
  });
}