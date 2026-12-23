import type { MeasureResult } from './types.ts';

/** Plurality comparison without cross-subject ranking (I4). */
export type LensComparison = {
  readonly lensId: string;
  readonly lensVersion: string;
  readonly resultDigest: string;
  readonly figureCount: number;
};

export function compareLensResults(results: readonly MeasureResult[]): readonly LensComparison[] {
  return Object.freeze(
    results.map((result) =>
      Object.freeze({
        lensId: result.lensId,
        lensVersion: result.lensVersion,
        resultDigest: result.resultDigest,
        figureCount: result.figures.length,
      }),
    ),
  );
}