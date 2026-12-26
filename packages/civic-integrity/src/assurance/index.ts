export * from './audit-package.ts';
export * from './canonical-report.ts';
export { stableAssuranceJson } from './canonical-json.ts';
export * from './capability-state-proof.ts';
export * from './counsel-packs.ts';
export * from './disaster-recovery-drill.ts';
export * from './go-no-go.ts';
export {
  measureSkyreyCivicPerformance,
  SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS,
  SKYREY_CIVIC_PERFORMANCE_REPORT_SCHEMA,
  type SkyreyCivicGoNoGoRow,
  type SkyreyCivicLatencySample,
  type SkyreyCivicPerformanceReportV1,
} from './performance.ts';
<<<<<<< HEAD
export * from './perf-qualify.ts';
export * from './qualification-report.ts';
export * from './qualify-steps.ts';
export * from './remediation-tracker.ts';
export * from './threat-coverage.ts';
=======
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
>>>>>>> origin/main
