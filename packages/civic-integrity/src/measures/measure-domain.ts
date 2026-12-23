import { computeDomainFigure } from './compute.ts';
import type { MeasureComputationContext } from './context.ts';
import type { DomainMeasureFigure, PolicyDomainId } from './types.ts';

/** One subject, one domain, one lens (P8.5) — thin wrapper over P8.7 compute. */
export function measureDomain(
  ctx: MeasureComputationContext,
  domainId: PolicyDomainId,
  subjectId: string,
): DomainMeasureFigure {
  return computeDomainFigure(ctx, domainId, subjectId);
}