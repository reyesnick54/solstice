/**
 * Civic Integrity Protocol (CIP) — SkyRey Wave 0 scaffolding.
 * L1–L4 institutional verification contracts, versioned events, evidence
 * payloads, pinned wire formats, and graph/gate module placeholders.
 */

export {
  assertAllCipInvariantsDocumented,
  CIP_INVARIANT_IDS,
  CIP_INVARIANTS,
  isCipInvariantId,
  type CipInvariantId,
  type CipInvariantRecord,
} from './invariants.ts';
export {
  CIP_DOMAIN_LAYERS,
  CIP_LAYER_DESCRIPTORS,
  layerOrdinal,
  type CipDomainLayer,
  type CipLayerDescriptor,
} from './layers.ts';
export {
  asInstitutionalSubjectId,
  assertInstitutionalSubject,
  CIP_SUBJECT_KINDS,
  isCipSubjectKind,
  type CipInstitutionalSubject,
  type CipInstitutionalSubjectId,
  type CipSubjectKind,
} from './subjects.ts';
export {
  DEFAULT_CIP_LEGAL_REVIEW,
  defaultCipLegalReview,
  CIP_LEGAL_REVIEW_STATES,
  type CipLegalReviewEnvelope,
  type CipLegalReviewState,
} from './legal-review.ts';
export {
  CIP_WAVE,
  civicIntegrityPackageManifest,
  type CivicIntegrityPackageManifest,
} from './wave.ts';

export * from './graph/index.ts';
export * from './sources/index.ts';
export * from './claim-engine/index.ts';
export { CIVIC_MEASURES_MODULE_PLACEHOLDER } from './measures/index.ts';
export {
  SKYREY_TESTNET_EMISSION_PARAMS_V2,
  SKYREY_TESTNET_EMISSION_PARAMS_V3,
  SKYREY_TESTNET_ACTIVE_PARAMETER_SET_VERSION,
  WISE_PHI_SCALE_PPM,
  Q32_SCALE,
  wiseEmissionTotal,
  wiseSplit,
  workMinorToWQ32,
  wQ32ToWorkMinor,
  type WiseContributionShare,
  type WiseParameterSet,
} from './emission/index.ts';
export { SKYREY_REWARD_MODULE_PLACEHOLDER } from './reward/index.ts';

export * from './events/index.ts';
export * from './evidence/index.ts';
export * from './sources/index.ts';
export * from './codec/index.ts';

export {
  CIVIC_POLICY_FACT_DEFINITIONS,
  CIVIC_POLICY_FACT_IDS,
  CIVIC_POLICY_FIXTURE_NOW,
  CIVIC_POLICY_REASON_CODES,
  CIVIC_PROHIBITED_DATA_CATEGORIES,
  CIVIC_RIGHT_OF_REPLY_ACTION_TYPE,
  CIVIC_SUBJECT_TYPES,
  CIVIC_VERIFICATION_ACTION_TYPE,
  SKYREY_EXCHANGE_ORDER_ACTION_TYPE,
  SKYREY_LIVE_CAPABILITY_IDS,
  civicKernelFactsFromProposedAction,
  evaluateCivicPolicyFacts,
  isCivicSubjectTypeAllowed,
  isProhibitedCivicDataCategory,
  jurisdictionCivicVerificationEnabled,
  materializeCivicActionIntent,
  skyreyCivicKernelFactsFromProposedAction,
  type CivicKernelActionIntent,
  type CivicLegalReviewState,
  type CivicPolicyFactDefinition,
  type CivicPolicyFactId,
  type CivicProhibitedDataCategory,
  type CivicSubjectType,
  type EvaluatedCivicPolicyFacts,
  type ProposedCivicAction,
  type ProposedCivicRightOfReplyAction,
  type ProposedCivicVerificationAction,
  type ProposedSkyreyTradingAction,
  type SkyreyCivicKernelFactMap,
  type SkyreyConsumerTradingOperation,
  type SkyreyTradingProfile,
} from './policy/facts.ts';

export {
  CLAIM_STATUSES,
  claimId,
  createProposedClaim,
  type Claim,
  type ClaimId,
  type ClaimStatus,
  type ClaimStatusRecord,
} from './status/status.ts';

export {
  ALLOWED_TRANSITIONS,
  applyTransition,
  isAllowedTransition,
  transitionRequiresGateDecision,
  type ApplyTransitionArgs,
  type TransitionRefusal,
  type TransitionRefusalCode,
} from './status/transitions.ts';

export type { GateDecision, GateConditionResults } from './gate/decision.ts';

export {
  DEFAULT_BRIDGING_PARAMS,
  fitBridging,
  predictBridging,
  type BridgingModel,
  type BridgingParams,
  type BridgingRating,
} from './verification/bridging.ts';
export {
  DEFAULT_COLLUSION_PARAMS,
  detectCollusionAndCapInfluence,
  coordinationFlagsForClusters,
  type CollusionCluster,
  type CollusionDetectionResult,
  type CollusionParams,
} from './verification/collusion.ts';
export { wilsonLower, TrackRecordStore, type TrackRecordCounters } from './verification/track-record.ts';
export {
  DEFAULT_TRUSTED_CORE_PARAMS,
  foldBridgingModel,
  fitCoreBridging,
  selectTrustedCoreMembership,
  type FoldedBridgingModel,
  type TrustedCoreMembership,
} from './verification/trusted-core.ts';
