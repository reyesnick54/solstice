/**
 * Wave 11 SkyRey assurance (civic side). One module per concern:
 *
 * - P11.2 fuzzing: `fuzz/civic-fuzz.ts`, `fuzz/differential-corpus.ts`
 * - P11.3 formal models: in the SunRey Chain formal registry (`packages/sunrey-chain/formal`), not here
 * - P11.4 performance: `performance.ts`
 * - P11.5 disaster recovery: `recovery.ts`, `reanchor.ts`
 * - P11.6 go/no-go: `go-no-go-metrics.ts`, `go-no-go.ts`, `brigading-campaign.ts`, `reidentification.ts`
 * - Capability activation: automated, in `packages/config/src/automated-activation.ts` (ADR-0059; replaced P11.7)
 * - P11.8 counsel packs: `counsel-pack.ts`, `counsel-topics.ts`, `counsel-safety.ts`
 * - P11.9 audit package and findings: `audit-package.ts`, `findings.ts`
 * - P11.10 qualification: `qualify-steps.ts`, `qualification-report.ts`, `capability-state-proof.ts`
 *
 * P11.1's threat register is checked by `scripts/check-skyrey-threat-coverage.mjs`.
 */

export * from './audit-package.ts';
export * from './canonical-report.ts';
export { stableAssuranceJson } from './canonical-json.ts';
export * from './capability-state-proof.ts';
export * from './counsel-pack.ts';
export * from './findings.ts';
export * from './qualification-report.ts';
export * from './qualify-steps.ts';

export {
  CIVIC_FUZZ_TARGET_IDS,
  CivicFuzzPropertyError,
  loadCivicVerifierVectors,
  runCivicFuzzProfile,
  runCivicFuzzTarget,
  type CivicFuzzProfileName,
  type CivicFuzzRunReport,
  type CivicFuzzTargetId,
  type CivicFuzzTargetResult,
} from './fuzz/civic-fuzz.ts';
export {
  buildCivicVerifierDifferentialCorpus,
  CIVIC_DIFFERENTIAL_CORPUS_REL,
  serializeCivicVerifierDifferentialCorpus,
  type CivicDifferentialCorpusV1,
} from './fuzz/differential-corpus.ts';
export { runCivicDigestStabilityProperty, runClaimStatusRandomWalk } from './fuzz/property-sequences.ts';

export * from './performance.ts';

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
} from './go-no-go.ts';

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

