import type { RouteOptimizationResult } from './types.ts';

export type RouteOptimizerBenchmark = {
  readonly baselinePathId: string | null;
  readonly optimizedPathId: string | null;
  readonly optimizerBeatsBaseline: boolean;
  readonly eligibleCount: number;
  readonly rejectedCount: number;
  readonly scoreDelta: number | null;
};

export function benchmarkAgainstBaseline(
  result: RouteOptimizationResult,
  baselineScore: number | null,
  optimizedScore: number,
): RouteOptimizerBenchmark {
  const beats =
    result.baselinePathId !== null &&
    result.recommendation !== null &&
    result.baselinePathId !== result.recommendation.recommendedPath.pathId;
  const scoreDelta =
    baselineScore === null ? null : baselineScore - optimizedScore;
  return Object.freeze({
    baselinePathId: result.baselinePathId,
    optimizedPathId: result.recommendation?.recommendedPath.pathId ?? null,
    optimizerBeatsBaseline: beats,
    eligibleCount: result.eligiblePathCount,
    rejectedCount: result.rejected.length,
    scoreDelta,
  });
}