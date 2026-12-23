import { civicRecordDigest } from '../codec/hash.ts';
import type {
  BoardDecisionRecord,
  LensComparisonRecord,
  LensVersionRecord,
  MeasureResultRecord,
  MeasureTraceRecord,
} from './store-types.ts';

export const CIVIC_BOARD_DECISION_SCHEMA = 'sunrey.civic_integrity.board_decision.v1' as const;
export const CIVIC_LENS_VERSION_SCHEMA = 'sunrey.civic_integrity.lens_version.v1' as const;
export const CIVIC_MEASURE_RESULT_SCHEMA = 'sunrey.civic_integrity.measure_result.v1' as const;
export const CIVIC_LENS_COMPARISON_SCHEMA = 'sunrey.civic_integrity.lens_comparison.v1' as const;
export const CIVIC_MEASURE_TRACE_SCHEMA = 'sunrey.civic_integrity.measure_trace.v1' as const;

export type AnchoredCivicMeasureRecord =
  | { readonly kind: 'board_decision'; readonly record: BoardDecisionRecord }
  | { readonly kind: 'lens_version'; readonly record: LensVersionRecord }
  | { readonly kind: 'measure_result'; readonly record: MeasureResultRecord }
  | { readonly kind: 'lens_comparison'; readonly record: LensComparisonRecord }
  | { readonly kind: 'measure_trace'; readonly record: MeasureTraceRecord };

function gapIntervalForDigest(record: MeasureResultRecord) {
  if (record.outcome !== 'GAP_INTERVAL' || record.gapInterval === null) {
    return null;
  }
  return Object.freeze({
    p5Q32: record.gapInterval.p5Q32.toString(),
    p50Q32: record.gapInterval.p50Q32.toString(),
    p95Q32: record.gapInterval.p95Q32.toString(),
  });
}

export function digestAnchoredMeasureResultRecord(record: MeasureResultRecord): string {
  return civicRecordDigest('sunrey/civic/measure_result/v1', {
    schema: CIVIC_MEASURE_RESULT_SCHEMA,
    resultId: record.resultId,
    subjectNodeId: record.subjectNodeId,
    policyDomainId: record.policyDomainId,
    lensId: record.lensId,
    lensVersion: record.lensVersion,
    asOfUtc: record.asOfUtc,
    outcome: record.outcome,
    gapInterval: gapIntervalForDigest(record),
    coverageKappaPpm: record.coverageKappaPpm.toString(),
    evidencedCommitmentCount: record.evidencedCommitmentCount,
    dueCommitmentCount: record.dueCommitmentCount,
    boardDecisionId: record.boardDecisionId,
    graphSnapshotDigest: record.graphSnapshotDigest,
    computationSeed: record.computationSeed,
    bootstrapSeed: record.bootstrapSeed,
    traceDigest: record.traceDigest,
    coverageThresholdPpm: record.coverageThresholdPpm.toString(),
    validTime: record.validTime,
    knowableAt: record.knowableAt,
    recordedAt: record.recordedAt,
  });
}

export function digestAnchoredMeasureTraceRecord(record: MeasureTraceRecord): string {
  return civicRecordDigest('sunrey/civic/measure_trace/v1', {
    schema: CIVIC_MEASURE_TRACE_SCHEMA,
    traceDigest: record.traceDigest,
    resultDigest: record.resultDigest,
    subjectNodeId: record.subjectNodeId,
    policyDomainId: record.policyDomainId,
    lensId: record.lensId,
    asOfUtc: record.asOfUtc,
    commitmentNodeIds: [...record.commitmentNodeIds],
    conductEventNodeIds: [...record.conductEventNodeIds],
    gateDecisionIds: [...record.gateDecisionIds],
    evidenceBatchIds: [...record.evidenceBatchIds],
    boardDecisionId: record.boardDecisionId,
    explainabilityDigest: record.explainabilityDigest,
    validTime: record.validTime,
    knowableAt: record.knowableAt,
    recordedAt: record.recordedAt,
  });
}

export function digestProjectionState(input: {
  readonly boardDecisions: readonly BoardDecisionRecord[];
  readonly lensVersions: readonly LensVersionRecord[];
  readonly measureResults: readonly MeasureResultRecord[];
  readonly lensComparisons: readonly LensComparisonRecord[];
  readonly measureTraces: readonly MeasureTraceRecord[];
}): string {
  return civicRecordDigest('sunrey/civic/measure_projection/v1', {
    schema: 'sunrey.civic_integrity.measure_projection.v1',
    boardDecisions: [...input.boardDecisions].map((row) => row.decisionId).sort(),
    lensVersions: [...input.lensVersions].map((row) => `${row.lensId}\0${row.lensVersion}`).sort(),
    measureResults: [...input.measureResults].map((row) => row.resultDigest).sort(),
    lensComparisons: [...input.lensComparisons].map((row) => row.comparisonId).sort(),
    measureTraces: [...input.measureTraces].map((row) => row.traceDigest).sort(),
  });
}