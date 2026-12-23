import {
  tracePublicationVerdict,
  type MeasureTrace,
  type PublishableVerdict,
} from './explain.ts';
import type { DomainMeasureFigure, MeasureResult } from './types.ts';

export type { PublishableVerdict };

function figureNeedsTrace(figure: DomainMeasureFigure): boolean {
  return figure.kind === 'MEASURED';
}

export function publishable(result: MeasureResult, trace?: MeasureTrace | null): PublishableVerdict {
  if (!trace) {
    const measured = result.figures.some(figureNeedsTrace);
    if (measured) {
      return Object.freeze({ ok: false, reason: 'missing_measure_trace' });
    }
    return Object.freeze({ ok: true });
  }
  if (trace.result.resultDigest !== result.resultDigest) {
    return Object.freeze({ ok: false, reason: 'trace_result_mismatch' });
  }
  return tracePublicationVerdict(trace, result);
}

export { tracePublicationVerdict };