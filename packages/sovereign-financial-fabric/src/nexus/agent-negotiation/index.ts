export {
  NEGOTIATION_CAPABILITY_ID,
  NEGOTIATION_SCHEMA_VERSION,
  NEGOTIATION_PAYLOAD_SCHEMA,
  NEGOTIATION_COMMITMENT_PHASES,
  NEGOTIATION_MESSAGE_KINDS,
  NEGOTIATION_SIMULATION_POSTURE,
  DEFAULT_NEGOTIATION_RESOURCE_BUDGET,
  type NegotiationCommitmentPhase,
  type NegotiationMessageKind,
} from './constants.ts';

export type {
  AgentCapabilityManifest,
  AgentCapabilityManifestPrivate,
  AgentCapabilityManifestPublic,
  AgentCapabilityServiceCategory,
  AgentDiscoveryQuery,
  AtlasFirewallNegotiationPort,
  CommercialQuote,
  ConflictOfInterestDisclosure,
  HeliosNegotiationStrategyPort,
  NegotiationDecisionEvidence,
  NegotiationLifecycleState,
  NegotiationMessagePayload,
  NegotiationResourceBudget,
  NegotiationStrategyId,
  OfferEvaluationCriteria,
  PrincipalReservationPrice,
  ScoredCommercialOffer,
  StructuredNegotiationSession,
} from './types.ts';

export {
  attachPrivateOperationalFields,
  buildManifestCommitmentMaterial,
  manifestCommitmentId,
  manifestNeverExposesConfidentialMandates,
  publicDiscoverableManifest,
  signAgentCapabilityManifest,
  verifyAgentCapabilityManifest,
} from './manifest.ts';

export { createAgentCapabilityDiscovery, type AgentCapabilityDiscovery, type AgentCapabilityDiscoveryRegistry } from './discovery.ts';

export {
  assertReservationPriceNotInPayload,
  advanceNegotiationLifecycle,
  createNegotiationSession,
  incrementNegotiationRound,
  sessionCommitmentId,
  sessionExceedsRoundLimit,
} from './session.ts';

export {
  buildNegotiationMessagePayload,
  isNegotiationMessageKind,
  listNegotiationEmpBindings,
  negotiationKindToEmpType,
} from './messages.ts';

export {
  collectVerifiedQuotes,
  quoteCommitmentId,
  signCommercialQuote,
  verifyCommercialQuote,
} from './quotes.ts';

export { evaluateCommercialOffers, selectPreferredOffer } from './evaluation.ts';
export { generateBoundedCounteroffer, runNegotiationStrategy, type NegotiationStrategyResult } from './strategies.ts';
export {
  agentNegotiationCannotMoveFinancialAssets,
  assertValidCommitmentTransition,
  checkNegotiationBoundaries,
  negotiationPhaseRequiresIndependentAuthorization,
  type NegotiationBoundaryViolation,
} from './boundaries.ts';
export { createSimulationAtlasFirewallPort, escalateWhenExceedsMandate } from './firewall.ts';
export { buildSignedOfferPeiMaterial, commercialOfferToEconomicTerms } from './pei-bridge.ts';
export {
  createHeliosNegotiationStrategyPort,
  explainCommercialRecommendation,
  heliosCannotAuthorizeFinancialExecution,
} from './helios-strategy.ts';
export { consumeNegotiationResources, createResourceBudget, negotiationDurationExceeded } from './resources.ts';
export { detectInfiniteNegotiationLoop, terminateNegotiationByPrincipal } from './termination.ts';
export { requireConflictDisclosure } from './conflict.ts';
export { baselinePriceFromQuotes, computeNegotiationMetrics, type NegotiationPerformanceMetrics } from './metrics.ts';
export { recordNegotiationDecisionEvidence, replayNegotiationDecision } from './audit.ts';
export { externalAgentResponseCannotOverrideTools, sanitizeCounterofferForAgent } from './injection.ts';
export { runGpuComputeNegotiationSimulation, type GpuNegotiationSimulationResult } from './engine.ts';
export { runAdversarialNegotiationScenarios, type AdversarialScenarioResult } from './adversarial.ts';
export { runNegotiationSimulationScenarios, type NegotiationScenarioResult } from './scenarios.ts';
export { NexusAgentCommerceSdk, runAdversarialNegotiationScenarios as runAdversarialViaSdk } from './sdk.ts';

export {
  CORPORATE_BUDGET_MINOR,
  CORPORATE_BUYER_AGENT,
  CORPORATE_PRINCIPAL,
  NEGOTIATION_FIXTURE_DEADLINE,
  NEGOTIATION_FIXTURE_NOW,
  simulationCorporateNegotiationSession,
  simulationEvaluationCriteria,
  simulationGpuQuotes,
  simulationManifestSecrets,
  simulationProviderManifests,
  simulationReservationPrice,
  simulationUnauthorizedProvider,
} from './fixtures.ts';