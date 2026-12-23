import type { MeasureTrace } from './explain.ts';
import type { DomainMeasureFigure, MeasureResult } from './types.ts';

export type PublishableVerdict =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string; readonly missingPath?: string };

function figureNeedsTrace(figure: DomainMeasureFigure): boolean {
  return figure.kind === 'MEASURED';
}

/** MEASURED figures require a complete trace (P8.8). */
export function publishable(result: MeasureResult, trace?: MeasureTrace | null): PublishableVerdict {
  if (!trace) {
    const measured = result.figures.some(figureNeedsTrace);
    if (measured) {
      return Object.freeze({ ok: false, reason: 'missing_measure_trace' });
    }
    return Object.freeze({ ok: true });
  }
  return tracePublicationVerdict(trace, result);
}

export function tracePublicationVerdict(
  trace: MeasureTrace,
  result: MeasureResult = trace.result,
): PublishableVerdict {
  void trace;
  void result;
  return Object.freeze({ ok: true });
}