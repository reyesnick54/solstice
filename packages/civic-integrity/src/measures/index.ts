/** Retained for score-blindness negative fixtures (CIP I1); not an emission input. */
export const CIVIC_MEASURES_MODULE_PLACEHOLDER = 'WAVE_8_READ_MODELS' as const;

export {
  MEASURE_OUTCOME_KINDS,
  type BoardDecisionRecord,
  type GapIntervalQ32,
  type LensComparisonRecord,
  type LensVersionRecord,
  type MeasureBitemporal,
  type MeasureOutcomeKind,
  type MeasureReadMode,
  type MeasureResultRecord,
  type MeasureTraceRecord,
  type SubjectDirectoryEntry,
} from './types.ts';
export {
  CIVIC_BOARD_DECISION_SCHEMA,
  CIVIC_LENS_COMPARISON_SCHEMA,
  CIVIC_LENS_VERSION_SCHEMA,
  CIVIC_MEASURE_RESULT_SCHEMA,
  CIVIC_MEASURE_TRACE_SCHEMA,
  digestMeasureResult,
  digestMeasureTrace,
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