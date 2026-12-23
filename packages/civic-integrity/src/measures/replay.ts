import type { AnchoredMeasureResultBatch } from './anchor.ts';
import { computeMeasureResult } from './compute.ts';
import type { MeasureComputationContext } from './context.ts';
import { digestMeasureResult } from './digest.ts';
import type { MeasureResult } from './types.ts';

export function replayMeasure(input: Readonly<{
  anchored: AnchoredMeasureResultBatch;
  context: MeasureComputationContext;
}>): MeasureResult {
  if (input.anchored.results.length !== 1) {
    throw new Error('replayMeasure: expected exactly one measure result in batch');
  }
  const expected = input.anchored.results[0]!;
  const replayed = computeMeasureResult(input.context);
  if (replayed.resultDigest !== expected.resultDigest) {
    throw new Error(
      `replayMeasure: digest mismatch expected ${expected.resultDigest} got ${replayed.resultDigest}`,
    );
  }
  if (digestMeasureResult(replayed) !== expected.resultDigest) {
    throw new Error('replayMeasure: digestMeasureResult inconsistent');
  }
  return replayed;
}
