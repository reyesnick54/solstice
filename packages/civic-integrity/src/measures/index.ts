/**
 * SkyRey civic measures (Wave 8). Board layer (P8.1) plus C2G computation and explainability.
 * Downstream economics and Exchange code must not import this module (CIP I1).
 */
export * from './board/index.ts';
export { ONE, q, qmul, qdiv, qsqrt, floorDiv, compareCodeUnits, type Q32 } from './fixed-public.ts';

export { computeDomainFigure, computeMeasureResult } from './compute.ts';
export { compareLensResults, type LensComparison } from './compare.ts';
export {
  digestBoardDecision,
  type ApproveLensVersionDecision,
  type AssignCommitmentDomainDecision,
  type BoardDecision,
  type BoardDecisionKind,
  type EvidenceWeightsDecision,
} from './board-decisions.ts';
export type { MeasureComputationContext } from './context.ts';
export { digestMeasureResult } from './digest.ts';
export type { GateDecisionWitness } from './gate-witness.ts';
export {
  digestLensSpec,
  lensSpecFromApproval,
  WAVE8_FIXTURE_LENS_LENIENT,
  WAVE8_FIXTURE_LENS_STRICT,
  type LensSpec,
} from './lens.ts';
export { clipQ32, ceilKappaTimesN, commitmentGapQ32, coverageQ32, weightedMeanGapQ32 } from './math.ts';
export { percentileFromSorted } from './percentiles.ts';
export { publishable, tracePublicationVerdict, type PublishableVerdict } from './publication.ts';
export type {
  ByteSpanExcerpt,
  CommitmentDomainBinding,
  DomainMeasureFigure,
  GapIntervalQ32,
  MeasureFigureKind,
  MeasureObservation,
  MeasureResult,
  PolicyDomainId,
  SnapshotRecord,
  SourceAdmissionRecord,
} from './types.ts';
export {
  explainMeasure,
  tracePassesI3,
  type MeasureTrace,
  type PublishableVerdict as TracePublishableVerdict,
  type TraceCommitmentLeaf,
  type TraceObservationLeaf,
  type TraceSourceLeaf,
} from './explain.ts';
export { buildCounterfactualReport, type CounterfactualReport } from './counterfactual.ts';
export { buildSensitivityReport, type LeaveOneOutRow, type SensitivityReport } from './sensitivity.ts';
export {
  CIP_MEASURE_ANALYSIS_VAULT_KIND,
  digestMeasureAnalysisPayload,
  fixtureMeasureAnalysisVault,
  sealMeasureAnalysis,
} from './analysis-vault.ts';
export {
  buildWave8ComparisonContexts,
  buildWave8MeasureContext,
  WAVE8_FIXTURE_AS_OF,
} from './fixtures/wave8-context.ts';