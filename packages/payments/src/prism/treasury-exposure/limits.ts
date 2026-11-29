import type { ExposureCategory } from './taxonomy.ts';
import type { AggregatedExposure, ExposureLimitEntry, LimitBreach, PrismUtcInstant } from './types.ts';

export function measuredExposureMinorForLimit(
  aggregated: AggregatedExposure,
  limit: ExposureLimitEntry,
): bigint {
  if (limit.exposureCategory === 'PLATFORM_AGGREGATE' || limit.exposureCategory === 'LEGAL_ENTITY_AGGREGATE') {
    return aggregated.totalCorporateMinor;
  }
  return aggregated.byCategory[limit.exposureCategory as ExposureCategory] ?? 0n;
}

export function effectiveExposureLimit(
  limit: ExposureLimitEntry,
  registry: ReadonlyMap<string, ExposureLimitEntry>,
): ExposureLimitEntry {
  let current = limit;
  const visited = new Set<string>([limit.limitId]);
  while (current.aggregateParentLimitId) {
    const parent = registry.get(current.aggregateParentLimitId);
    if (!parent || visited.has(parent.limitId)) {
      break;
    }
    visited.add(parent.limitId);
    current = Object.freeze({
      ...current,
      approvedMaximumMinor:
        current.approvedMaximumMinor < parent.approvedMaximumMinor
          ? current.approvedMaximumMinor
          : parent.approvedMaximumMinor,
      warningThresholdMinor:
        current.warningThresholdMinor < parent.warningThresholdMinor
          ? current.warningThresholdMinor
          : parent.warningThresholdMinor,
      suspensionThresholdMinor:
        current.suspensionThresholdMinor < parent.suspensionThresholdMinor
          ? current.suspensionThresholdMinor
          : parent.suspensionThresholdMinor,
    });
  }
  return current;
}

export function evaluateExposureAgainstLimits(input: {
  readonly measuredMinor: bigint;
  readonly limit: ExposureLimitEntry;
  readonly registry: ReadonlyMap<string, ExposureLimitEntry>;
  readonly at: PrismUtcInstant;
}): readonly LimitBreach[] {
  const effective = effectiveExposureLimit(input.limit, input.registry);
  const breaches: LimitBreach[] = [];
  if (input.measuredMinor >= effective.suspensionThresholdMinor) {
    breaches.push(
      Object.freeze({
        limitId: effective.limitId,
        measuredMinor: input.measuredMinor,
        thresholdKind: 'SUSPENSION',
        at: input.at,
      }),
    );
  } else if (input.measuredMinor >= effective.warningThresholdMinor) {
    breaches.push(
      Object.freeze({
        limitId: effective.limitId,
        measuredMinor: input.measuredMinor,
        thresholdKind: 'WARNING',
        at: input.at,
      }),
    );
  }
  if (input.measuredMinor > effective.approvedMaximumMinor) {
    breaches.push(
      Object.freeze({
        limitId: effective.limitId,
        measuredMinor: input.measuredMinor,
        thresholdKind: 'MAXIMUM',
        at: input.at,
      }),
    );
  }
  return Object.freeze(breaches);
}