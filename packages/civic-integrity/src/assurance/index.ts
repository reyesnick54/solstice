export { stableAssuranceJson } from './canonical-json.ts';
export {
  measureSkyreyCivicPerformance,
  SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS,
  SKYREY_CIVIC_PERFORMANCE_REPORT_SCHEMA,
  type SkyreyCivicGoNoGoRow,
  type SkyreyCivicLatencySample,
  type SkyreyCivicPerformanceReportV1,
} from './performance.ts';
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

/**
 * P11.6 SkyRey go/no-go trust metrics (simulation only).
 */

export {
  BRIGADING_CAMPAIGN_MIN_ATTACKS,
  runBrigadingResistanceCampaign,
  type BrigadingCampaignResultV1,
} from './brigading-campaign.ts';

export {
  runReidentificationSuite,
  reidentificationSuiteDigest,
  type ReidentificationAttemptV1,
  type ReidentificationSuiteInput,
} from './reidentification.ts';

export {
  buildDefaultGoNoGoInputs,
  buildGoNoGoMetrics,
  buildGoNoGoReport,
  decideGoNoGo,
  dispersionCheckDisabledCorroboration,
  goNoGoReportDigestBody,
  metricEligibleForGo,
  renderGoNoGoMarkdown,
  sealGoNoGoReportToVault,
  type DataProvenance,
  type DesignPartnerContractsV1,
  type GoNoGoDecision,
  type GoNoGoInputs,
  type GoNoGoMetricId,
  type GoNoGoMetricV1,
  type GoNoGoReportV1,
  type SkyreyIncidentRegisterV1,
} from './go-no-go.ts';