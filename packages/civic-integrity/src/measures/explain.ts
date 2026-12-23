import type { MeasureComputationContext } from './context.ts';
import type { MeasureResult } from './types.ts';

/** P8.8 extends this tree; P8.7 exports the shell type only. */
export type MeasureTrace = {
  readonly result: MeasureResult;
  readonly complete: boolean;
  readonly traceDigest: string;
};

export function explainMeasure(
  _result: MeasureResult,
  _ctx: MeasureComputationContext,
): MeasureTrace {
  throw new Error('explainMeasure is implemented in P8.8');
}