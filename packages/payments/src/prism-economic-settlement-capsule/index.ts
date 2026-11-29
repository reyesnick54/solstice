export {
  ESC_CAPABILITY_ID,
  ESC_DISCLOSURE_DOMAIN,
  ESC_DISCLOSURE_FIELDS,
  ESC_DISCLOSURE_PROFILES,
  ESC_EVIDENCE_KIND,
  ESC_LIFECYCLE_EVIDENCE_KIND,
  ESC_LIFECYCLE_STATES,
  ESC_MATERIAL_TERMS_DOMAIN,
  ESC_SCHEMA_VERSION,
  ESC_SIGNATURE_DOMAIN,
  ESC_SIMULATION_POSTURE,
  ESC_TERMINAL_STATES,
  type EscDisclosureProfile,
  type EscLifecycleStatus,
} from './constants.ts';

export type {
  EconomicSettlementCapsule,
  EscAssetAmount,
  EscCapsuleLifecycleHistoryEntry,
  EscDisclosedCapsule,
  EscExecutionGateInput,
  EscExecutionGateResult,
  EscSigningCredential,
  EscVerificationContext,
  EscVerificationResult,
  NexusEconomicMessageSlot,
  ProofOfEconomicIntentSlot,
  SettlementDependencyGraph,
  SettlementDependencyNode,
} from './types.ts';

export {
  assertEscLifecycleTransition,
  isTerminalEscStatus,
  mayExecuteCapsule,
  mayResumeAfterException,
} from './lifecycle.ts';

export {
  authorizationBindingDigest,
  capsuleBodyCommitment,
  deriveCapsuleId,
  extractMaterialTerms,
  materialChangeInvalidatesAuthorization,
  materialTermsCommitment,
  type EscMaterialTerms,
} from './commitment.ts';

export { escSignatureMaterial, signEconomicSettlementCapsule, verifyEscSignature, type BuildEscCapsuleInput } from './signing.ts';

export {
  assertCapsuleReadyForExecution,
  evaluateCapsuleExecutionGate,
  verifyEconomicSettlementCapsule,
} from './verification.ts';

export {
  InMemoryEscCapsuleStore,
  rehydrateEscStoreFromVault,
  sealCapsuleToEvidenceVault,
  sealEscLifecycleTransition,
  type EscCapsuleStoreSnapshot,
  type EscEvidenceSealer,
} from './store.ts';

export { planCapsuleSettlementRecovery, type EscRecoveryPlan } from './recovery.ts';

export {
  assertEscDisclosurePrivacySafe,
  discloseEscCapsule,
  verifyDisclosedEscCapsule,
} from './privacy.ts';

export {
  ESC_FIXTURE_EXPIRES,
  ESC_FIXTURE_IDEMPOTENCY,
  ESC_FIXTURE_NONCE,
  ESC_FIXTURE_NOW,
  ESC_FIXTURE_QUOTE_EXPIRES,
  ESC_FIXTURE_TENANT,
  buildEscFixtureCapsule,
  buildEscFixtureDraft,
  escFixtureCredential,
} from './fixtures.ts';

export {
  ESC_INVALID_MATERIAL_TERMS_VECTOR,
  ESC_INVALID_RECIPIENT_VECTOR,
  ESC_INVALID_SIGNATURE_VECTOR,
  ESC_VALID_CAPSULE_VECTOR,
  ESC_VECTOR_EXPECTATIONS,
} from './vectors.ts';

export {
  UNIMPLEMENTED_NEXUS_MESSAGE_PORT,
  UNIMPLEMENTED_POEI_PORT,
  bindEscToAtlasSettlementCertificate,
  bindEscToConditionalSettlement,
  type EscAtlasConditionalSettlementBinding,
  type EscSettlementCertificateSlot,
  type EscUniversalRailBinding,
  type NexusEconomicMessagePort,
  type ProofOfEconomicIntentPort,
} from './integration.ts';

export { createPrismEscService, type PrismEscService } from './service.ts';

import { ESC_SIMULATION_POSTURE, ESC_SCHEMA_VERSION } from './constants.ts';

export const PRISM_ECONOMIC_SETTLEMENT_CAPSULE_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-economic-settlement-capsule',
  schemaVersion: ESC_SCHEMA_VERSION,
  environment: 'simulation' as const,
  productionActive: ESC_SIMULATION_POSTURE.productionActive,
  liveConnectivityEnabled: ESC_SIMULATION_POSTURE.liveConnectivityEnabled,
  mayPostLedger: ESC_SIMULATION_POSTURE.mayPostLedger,
  mayIssueExecutionAuthority: ESC_SIMULATION_POSTURE.mayIssueExecutionAuthority,
  capsuleIsExecutionAuthority: ESC_SIMULATION_POSTURE.capsuleIsExecutionAuthority,
});