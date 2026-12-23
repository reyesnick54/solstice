import type { UtcInstant } from '@solstice/domain';

/** Q32.32 commitment–conduct gap interval endpoints (floor). I4: never named score/rank/index. */
export type CivicGapIntervalQ32 = Readonly<{
  readonly p5Q32: bigint;
  readonly p50Q32: bigint;
  readonly p95Q32: bigint;
}>;

export type MeasureOutcomeState = 'MEASURED' | 'INSUFFICIENT_EVIDENCE';

export type MeasureResult = Readonly<{
  readonly lensId: string;
  readonly lensVersion: string;
  readonly subjectNodeId: string;
  readonly policyDomainId: string;
  readonly asOf: UtcInstant;
  readonly outcomeState: MeasureOutcomeState;
  readonly gapInterval: CivicGapIntervalQ32 | null;
  readonly coverageQ32: bigint;
  readonly replaySeed: string;
  readonly graphSnapshotDigest: string;
  readonly boardDecisionRefs: readonly string[];
  readonly lensParameterSetId: string;
}>;

export type LensDisagreement = Readonly<{
  readonly intervalsOverlap: boolean;
  readonly medianGapDifferenceQ32: bigint | null;
  readonly coverageDifferenceQ32: bigint;
  readonly outcomeStatesDiffer: boolean;
}>;

export type LensComparison = Readonly<{
  readonly subjectNodeId: string;
  readonly policyDomainId: string;
  readonly asOf: UtcInstant;
  /** One entry per publishable lens, sorted by lensId (code-unit order). */
  readonly results: readonly MeasureResult[];
  readonly disagreement: LensDisagreement;
  readonly flagged: boolean;
}>;

export function compareLensComparisons(left: LensComparison, right: LensComparison): boolean {
  return (
    left.subjectNodeId === right.subjectNodeId &&
    left.policyDomainId === right.policyDomainId &&
  left.asOf === right.asOf &&
    left.flagged === right.flagged &&
    left.results.length === right.results.length &&
    left.results.every((row, index) => {
      const other = right.results[index];
      if (!other) {
        return false;
      }
      return (
        row.lensId === other.lensId &&
        row.outcomeState === other.outcomeState &&
        row.coverageQ32 === other.coverageQ32 &&
        row.replaySeed === other.replaySeed &&
        row.gapInterval?.p5Q32 === other.gapInterval?.p5Q32 &&
        row.gapInterval?.p50Q32 === other.gapInterval?.p50Q32 &&
        row.gapInterval?.p95Q32 === other.gapInterval?.p95Q32
      );
    })
  );
}