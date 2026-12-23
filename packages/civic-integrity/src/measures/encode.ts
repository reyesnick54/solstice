import { commitCanonical } from '@solstice/sunrey-chain';

import type { DomainMeasureFigure, MeasureResult } from './types.ts';

export function measureResultCanonicalJson(result: MeasureResult): string {
  const body = {
    asOf: result.asOf,
    lensId: result.lensId,
    lensVersion: result.lensVersion,
    figures: result.figures.map((figure) => ({
      kind: figure.kind,
      policyDomainId: figure.policyDomainId,
      subjectId: figure.subjectId,
      coverageQ32: figure.coverageQ32.toString(10),
      interval: figure.interval
        ? {
            p05Q32: figure.interval.p05Q32.toString(10),
            p50Q32: figure.interval.p50Q32.toString(10),
            p95Q32: figure.interval.p95Q32.toString(10),
          }
        : null,
      lensVersion: figure.lensVersion,
      methodDigest: figure.methodDigest,
      graphSnapshotDigest: figure.graphSnapshotDigest,
      seed: figure.seed,
      boardDecisionDigests: [...figure.boardDecisionDigests],
      stability: figure.stability,
    })),
    resultDigest: result.resultDigest,
  };
  return commitCanonical(body);
}

/** Human-readable canonical body for tests (digest uses commitCanonical). */
export function measureResultCanonicalBodyForTest(result: MeasureResult): string {
  return JSON.stringify({
    asOf: result.asOf,
    lensId: result.lensId,
    lensVersion: result.lensVersion,
    figures: result.figures.map((figure) => ({
      kind: figure.kind,
      interval: figure.interval,
    })),
    resultDigest: result.resultDigest,
  });
}

export function deepFigureHasInterval(figure: DomainMeasureFigure): boolean {
  return figure.interval !== null;
}

export function insufficientFiguresHaveNoInterval(result: MeasureResult): boolean {
  for (const figure of result.figures) {
    if (figure.kind === 'INSUFFICIENT_EVIDENCE' && figure.interval !== null) {
      return false;
    }
  }
  return true;
}
