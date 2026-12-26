export * from './audit-package.ts';
export * from './canonical-report.ts';
export { stableAssuranceJson } from './canonical-json.ts';
export * from './capability-state-proof.ts';
export * from './counsel-packs.ts';
export * from './go-no-go.ts';
export {
  measureSkyreyCivicPerformance,
  SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS,
  SKYREY_CIVIC_PERFORMANCE_REPORT_SCHEMA,
  type SkyreyCivicGoNoGoRow,
  type SkyreyCivicLatencySample,
  type SkyreyCivicPerformanceReportV1,
} from './performance.ts';
export * from './perf-qualify.ts';
export * from './qualification-report.ts';
export * from './qualify-steps.ts';
export * from './remediation-tracker.ts';
export * from './threat-coverage.ts';
export {
  SKYREY_FORMAL_CLAIM_LANGUAGE,
  SKYREY_FORMAL_NOT_WHOLE_SYSTEM,
  type SkyreyFormalAssuranceReport,
  type SkyreyInvariantRegistry,
  type ModelCheckResult,
} from './types.ts';
export { exploreModel, requireVerified, type FormalModel } from './explore.ts';
export { loadSkyreyInvariantRegistry, loadSkyreyFormalModelRegistry } from './registry.ts';
export { buildSkyreyFormalAssuranceReport } from './report.ts';
export {
  runAllSkyreyFormalModelChecks,
  SKYREY_FORMAL_MODEL_IDS,
} from './models/index.ts';
export { assertClaimStatusModelMatchesImplementation } from './conformance.ts';
export {
  runClaimStatusRandomWalk,
  runCivicDigestStabilityProperty,
} from './property-sequences.ts';
export { runCivicFuzzProfile, CIVIC_FUZZ_SMOKE, CIVIC_FUZZ_EXTENDED } from './fuzz/civic-fuzz.ts';
export {
  SKYREY_CIP_SYSTEM_THREAT_MODEL_REL,
  SKYREY_TESTIMONY_THREAT_MODEL_REL,
  SKYREY_THREAT_COVERAGE_VERSION,
  buildSkyReyThreatCoverageRegistry,
  listSkyReyThreatCoverageMissingEvidence,
  type SkyReyThreatCategory,
  type SkyReyThreatCoverageRow,
} from './threat-registry.ts';

export const SKYREY_FORMAL_ASSURANCE_CAPABILITY = Object.freeze({
  capabilityId: 'skyrey-formal-assurance',
  reference: 'P11.3',
  owner: 'packages/civic-integrity/src/assurance',
  productionActivated: false,
  environment: 'simulation' as const,
  notWholeSystemVerification: true,
  claimLanguage: 'model checked within stated bounds' as const,
});

/**
 * P11.5 SkyRey civic disaster-recovery assurance (simulation only).
 */
export {
  buildIntegrityExportNdjson,
  civicEventEnvelopeBytes,
  deriveMonthlyGraphSnapshotAnchors,
  fullRebuildCivicRecordAfterStoreLoss,
  runSealedStateKeyRecoveryCeremonyDrill,
  runSkyReyCivicDisasterRecoveryDrill,
  runTestimonyCustodianToleranceDrill,
  scanCivicIntegrityExportCorruption,
  scanEvidenceVaultRecordCorruption,
  verifyCivicEventLogReplayFromSequenceZero,
  type CivicAnchoredEpochRootV1,
  type CivicFullRebuildInput,
  type CivicFullRebuildResult,
  type CivicMonthlyGraphSnapshotAnchorV1,
  type CivicRecordCorruptionMismatch,
  type SkyReyCivicDisasterRecoveryDrillReport,
  type SkyReyCivicDrillScenarioId,
  type SkyReyCivicDrillScenarioResult,
} from './recovery.ts';

export {
  findMissingEvidenceAnchorTransactions,
  planEvidenceAnchorReanchor,
  planEvidenceAnchorReanchors,
  reanchorRecordDigest,
  REANCHOR_RECORD_SCHEMA,
  type CivicChainEvidenceAnchorTx,
  type ReanchorPlanOutcome,
  type ReanchorRecordV1,
} from './reanchor.ts';

export {
  GO_NO_GO_REPORT_KIND,
  buildSkyReyGoNoGoReport,
  digestGoNoGoReportBody,
  renderGoNoGoMarkdown,
  runSkyReyGoNoGoAssurance,
  sealSkyReyGoNoGoReport,
  writeSkyReyGoNoGoLatestJson,
  type GoNoGoReportBodyV1,
  type GoNoGoReportV1,
} from './trust-metrics-go-no-go.ts';

export {
  BRIGADING_CAMPAIGN_ATTACK_MIN,
  runBrigadingResistanceCampaign,
  type BrigadingCampaignReportV1,
} from './brigading-campaign.ts';

export {
  collectSkyReyGoNoGoMetrics,
  DEFAULT_SKYREY_ASSURANCE_PATHS,
  decideGoFromMetrics,
  type AssuranceProvenance,
  type CollectGoNoGoMetricsInput,
  type GoNoGoMetricStatus,
  type SkyReyAssurancePaths,
  type SkyReyGoNoGoMetricId,
  type SkyReyGoNoGoMetricV1,
} from './go-no-go-metrics.ts';

export {
  runReidentificationAssuranceSuite,
  type ReidentificationAttackId,
  type ReidentificationSuiteReportV1,
} from './reidentification.ts';

export * from './activation-state-machine.ts';
export * from './counsel-pack.ts';
