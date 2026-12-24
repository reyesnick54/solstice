/**
 * SkyRey civic measures (Wave 8). Board layer (P8.1) plus C2G computation, explainability, and P8.9 read models.
 * Downstream economics and Exchange code must not import this module (CIP I1).
 */

/** Retained for score-blindness negative fixtures (CIP I1); not an emission input. */
export const CIVIC_MEASURES_MODULE_PLACEHOLDER = 'WAVE_8_READ_MODELS' as const;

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
  WAVE8_FIXTURE_LENS_BAYES,
  WAVE8_FIXTURE_LENS_LENIENT,
  WAVE8_FIXTURE_LENS_STRICT,
  type LensSpec,
} from './lens.ts';
export { clipQ32, ceilKappaTimesN, commitmentGapQ32, coverageQ32, weightedMeanGapQ32 } from './math.ts';
export {
  LN2_Q32,
  MAX_REJECTION_ITERATIONS,
  betaDrawStream,
  qexp,
  qln,
  qpow,
  sampleBetaQ32,
  sampleGammaQ32,
  sampleNormalQ32,
  sampleStandardNormalQ32,
  uOpen,
} from './math/index.ts';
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
export {
  acceptCommitmentObservation,
  parseQuantityMinorFromAssertion,
  CIP_COMMITMENT_OBSERVATION_SCHEMA,
  type CommitmentObservationV1,
  type CommitmentObserved,
} from './observations.ts';
export {
  evidenceState,
  evidenceWeightsInForce,
  weightForEvidenceState,
  type LensEvidenceRules,
  type SourceRevisionSignal,
} from './evidence-weight.ts';
export { evaluateCommitment, type CommitmentEvidenceSummary, type EvaluatedObservation } from './evaluate.ts';
export { claimStatusAsOf } from './claim-status-read.ts';
export {
  LENS_SPEC_DOMAIN,
  LENS_SPEC_SCHEMA,
  digestMethodSources,
  encodeLensSpecWire,
  lensSpecDigest,
  type LensEstimator,
  type LensParameters,
  type LensSpecV1,
} from './lens/spec.ts';
export {
  LENS_VERSIONS_ANCHOR_SCHEMA,
  buildLensVersionsAnchorPayload,
  type AnchoredLensVersionRow,
} from './lens/anchor.ts';
export {
  METHOD_DIGEST_SOURCE_PATHS,
  currentMethodDigest,
  loadPinnedMethodDigest,
} from './lens/method-digest.ts';
export {
  LensRegistry,
  type LensRegistryRefusal,
  type LensVersion,
  type LensVersionStatus,
} from './lens/registry.ts';
export {
  lensesAreIndependent,
  publishableLensesFor,
  type PublishableLensesResult,
} from './lens/plurality.ts';
export {
  buildLensAggregationResult,
  LENS_AGGREGATION_RESULT_SCHEMA,
  type LensAggregationResult,
} from './lens/aggregation.ts';
export { anchorMeasureResults, evidenceAnchorMetadata, CIVIC_MEASURE_RESULTS_ANCHOR_SCHEMA } from './anchor.ts';
export type { AnchoredMeasureResultBatch } from './anchor.ts';
export { replayMeasure } from './replay.ts';
export { measureDomain } from './measure-domain.ts';
export {
  measureResultCanonicalJson,
  insufficientFiguresHaveNoInterval,
  deepFigureHasInterval,
  measureResultCanonicalBodyForTest,
} from './encode.ts';

export {
  MEASURE_OUTCOME_KINDS,
  type BoardDecisionRecord,
  type LensComparisonRecord,
  type LensVersionRecord,
  type MeasureBitemporal,
  type MeasureOutcomeKind,
  type MeasureReadMode,
  type MeasureResultRecord,
  type MeasureTraceRecord,
  type StoredGapIntervalQ32,
  type SubjectDirectoryEntry,
} from './store-types.ts';
export {
  CIVIC_BOARD_DECISION_SCHEMA,
  CIVIC_LENS_COMPARISON_SCHEMA,
  CIVIC_LENS_VERSION_SCHEMA,
  CIVIC_MEASURE_RESULT_SCHEMA,
  CIVIC_MEASURE_TRACE_SCHEMA,
  digestAnchoredMeasureResultRecord,
  digestAnchoredMeasureTraceRecord,
  digestProjectionState,
  type AnchoredCivicMeasureRecord,
} from './records.ts';
export {
  applyIncrementalAnchored,
  projectAnchoredRecords,
  rebuildMeasureStoreFromAnchored,
} from './projection.ts';
export {
  buildBoardDecisionLog,
  buildCoverageView,
  buildLensCatalogView,
  buildMeasureTraceView,
  buildSubjectDomainMeasureView,
  decodeExportCursor,
  encodeExportCursor,
  exportSubjectMeasures,
  listSubjectDirectory,
  type BoardDecisionLogView,
  type CoverageQuery,
  type CoverageView,
  type ExportCursor,
  type LensCatalogView,
  type MeasureTraceQuery,
  type MeasureTraceView,
  type SubjectDomainMeasureQuery,
  type SubjectDomainMeasureRow,
  type SubjectDomainMeasureView,
  type SubjectMeasuresExportPage,
} from './read-models.ts';
export {
  createInMemoryMeasureStore,
  filterBoardDecisions,
  registerMeasureStoreContractTests,
  runMeasureStoreContractSuite,
  type InMemoryMeasureStore,
  type MeasureStoreAppendResult,
  type MeasureStorePort,
  type MeasureStoreSnapshot,
} from './store.ts';
export {
  wave8AnchoredFixtureRecords,
  WAVE8_FIXTURE_DOMAIN,
  WAVE8_FIXTURE_SUBJECT,
  WAVE8_FIXTURE_TIMES,
} from './fixtures-wave8.ts';
export {
  measureEntityCanonicalJson,
  normalizeBoardDecision,
  normalizeLensComparison,
  normalizeLensVersion,
  normalizeMeasureResult,
  normalizeMeasureTrace,
  parseMeasureEntityCanonical,
} from './serialize.ts';
