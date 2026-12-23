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
export { PUBLICATION_ENABLED } from './measures/index.ts';
export type {
  BoardDecisionApproval,
  BoardDecisionKind,
  BoardDecisionPayload,
  BoardDecisionV1,
  MethodologyBoardGenesisV1,
  MethodologyBoardMember,
  MethodologyBoardRegistryEvent,
} from './measures/board.ts';
export {
  BOARD_DECISION_SCHEMA,
  DEFAULT_METHODOLOGY_BOARD_QUORUM,
  MethodologyBoardRegistry,
  activeDecisions,
  boardDecisionPayloadDigest,
  boardMemberPublicKeyFromSeed,
  commitmentsInDomain,
  domainOf,
  fixtureTaxonomyPayload,
  recordMethodologyBoardGenesis,
  sealBoardDecision,
  signBoardDecisionApproval,
} from './measures/board.ts';
export type { MeasureDomainDefinition, MeasureDomainTaxonomyV1 } from './measures/domain.ts';
export {
  FIXTURE_MEASURE_DOMAIN_TAXONOMY_DOMAINS,
  MEASURE_DOMAIN_TAXONOMY_SCHEMA,
  buildMeasureDomainTaxonomy,
  fixtureMeasureDomainTaxonomy,
  validateMeasureDomainTaxonomyDomains,
} from './measures/domain.ts';
export {
  CIVIC_BOARD_DECISIONS_ANCHOR_SCHEMA,
  boardDecisionsAnchorPayload,
  buildBoardDecisionsAnchorBatch,
} from './measures/anchor.ts';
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
export * from './privacy/index.ts';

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

export * from './verification/index.ts';
