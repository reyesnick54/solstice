import { civicRecordDigest } from '../codec/hash.ts';
import type { MeasureResult } from './types.ts';

export function digestMeasureResult(result: MeasureResult): string {
  const payload = {
    asOf: result.asOf,
    lensId: result.lensId,
    lensVersion: result.lensVersion,
    figures: result.figures.map((figure) => ({
      ...figure,
      coverageQ32: figure.coverageQ32.toString(),
      interval: figure.interval
        ? {
            p05Q32: figure.interval.p05Q32.toString(),
            p50Q32: figure.interval.p50Q32.toString(),
            p95Q32: figure.interval.p95Q32.toString(),
          }
        : null,
    })),
  };
  return civicRecordDigest('sunrey/civic/measure_result/v1', payload);
}