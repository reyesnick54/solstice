/**
 * SFF3-013 — ATLAS Continuous Institutional Reconciliation Mesh.
 * Extends packages/sunrey-chain/src/atlas (SFF3-005). Simulation only.
 */

export {
  RECONCILIATION_CLASSIFICATIONS,
  RECONCILIATION_SOURCE_SYSTEMS,
  RECONCILIATION_RUN_MODES,
  DISCREPANCY_SEVERITIES,
  DISCREPANCY_RESOLUTION_STATUSES,
  MATCH_CONFIDENCE_LEVELS,
  INSTITUTIONAL_SUSPENSION_SCOPES,
  RECONCILIATION_SOURCE_PAIRS,
  type ReconciliationClassification,
  type ReconciliationSourceSystem,
  type ReconciliationRunMode,
  type DiscrepancySeverity,
  type DiscrepancyResolutionStatus,
  type MatchConfidenceLevel,
  type InstitutionalSuspensionScope,
} from './taxonomy.ts';

export type {
  InstitutionalReconciliationProfile,
  FinancialReconciliationRecord,
  ReconciliationMatchResult,
  ReconciliationCheckpoint,
  FinancialDiscrepancy,
  ReconciliationRunReport,
  InstitutionalSettlementSuspension,
  HeliosReconciliationInsight,
  CompensatingCorrectionRequest,
  CompensatingCorrectionResult,
} from './types.ts';

export {
  freezeInstitutionalReconciliationProfile,
  simulationInstitutionReconciliationProfile,
  profileCoversRecord,
} from './profile.ts';

export { runHierarchicalMatching, type HierarchicalMatchOutcome } from './matcher.ts';
export { classifyDiscrepancySeverity } from './severity.ts';
export {
  InMemoryDiscrepancyRegistry,
  registerMatchAsDiscrepancy,
  type DiscrepancyRegistryStore,
} from './discrepancy-registry.ts';
export { InMemoryCheckpointStore, recordsAfterWatermark, checkpointFromRecords, type CheckpointStore } from './checkpoint.ts';
export { AtlasReconciliationMeshService, type MultiSourceReconciliationInput, type ReconciliationMeshPorts } from './mesh-service.ts';
export { bindReconciliationToSettlementCertificate, type AtlasSettlementCertificateBinding } from './certificate.ts';
export { buildReconciliationOperationalMetrics, type ReconciliationOperationalMetrics } from './metrics.ts';
export { heliosAnalyzeReconciliationPatterns, type HeliosReconciliationAnalysisPort } from './helios.ts';
export {
  executeAuthorizedCompensatingCorrection,
  type UniversalLedgerCorrectionPort,
} from './correction.ts';
export {
  InMemoryTargetedSuspensionStore,
  proposeMaterialDiscrepancySuspension,
  type InstitutionalRiskEnginePort,
  type TargetedSuspensionStore,
} from './risk-controls.ts';
export {
  runAtlasReconciliationMeshSimulations,
  runCompensatingCorrectionSimulation,
  type SimulationScenarioResult,
} from './simulate.ts';