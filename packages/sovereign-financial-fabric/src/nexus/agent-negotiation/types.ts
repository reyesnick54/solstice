import type { NegotiationCommitmentPhase, NegotiationMessageKind } from './constants.ts';
import type { EconomicMessageType } from '../economic-message-protocol/message-type-registry.ts';

export type AgentCapabilityServiceCategory =
  | 'COMPUTE_GPU'
  | 'DATA_ANALYTICS'
  | 'PAYMENTS_ORCHESTRATION'
  | 'INFORMATION_SERVICE'
  | 'LOGISTICS_CAPACITY';

export type AgentCapabilityManifestPublic = {
  readonly schemaVersion: string;
  readonly manifestId: string;
  readonly manifestVersion: string;
  readonly agentIdentityRef: string;
  readonly controllingPrincipalRef: string;
  readonly operatorIdentityRef: string;
  readonly serviceCategories: readonly AgentCapabilityServiceCategory[];
  readonly economicCapabilityRefs: readonly string[];
  readonly communicationProtocols: readonly string[];
  readonly commercialInteractionTypes: readonly string[];
  readonly authorizedJurisdictions: readonly string[];
  readonly serviceAvailability: 'AVAILABLE' | 'LIMITED' | 'UNAVAILABLE';
  readonly verificationCredentialRefs: readonly string[];
  readonly capabilityLimitationRefs: readonly string[];
  readonly manifestExpiresAt: string;
  readonly manifestCommitmentId: string;
  readonly signatureHex: string;
  readonly revocationStatus: 'ACTIVE' | 'REVOKED' | 'SUSPENDED';
};

/** Never published in discovery indexes. */
export type AgentCapabilityManifestPrivate = {
  readonly internalMandateRef: string;
  readonly modelCredentialRefs: readonly string[];
  readonly customerBudgetRefs: readonly string[];
  readonly institutionalRestrictedDataRefs: readonly string[];
};

export type AgentCapabilityManifest = AgentCapabilityManifestPublic & {
  readonly privateOperational?: AgentCapabilityManifestPrivate;
};

export type AgentDiscoveryQuery = {
  readonly serviceCategory?: AgentCapabilityServiceCategory;
  readonly verifiedCapabilityRef?: string;
  readonly economicResourceType?: string;
  readonly jurisdiction?: string;
  readonly availability?: AgentCapabilityManifestPublic['serviceAvailability'];
  readonly institutionalQualification?: string;
  readonly requiredSecurityCharacteristics?: readonly string[];
  readonly authorizedCommercialRelationship?: string;
};

export type NegotiationLifecycleState =
  | 'DISCOVERY'
  | 'QUOTING'
  | 'NEGOTIATING'
  | 'EVALUATING'
  | 'PROPOSAL_READY'
  | 'AWAITING_PRINCIPAL'
  | 'TERMINATED'
  | 'REVOKED'
  | 'COMPLETED';

export type StructuredNegotiationSession = {
  readonly schemaVersion: string;
  readonly sessionId: string;
  readonly requestingAgentRef: string;
  readonly respondingAgentRefs: readonly string[];
  readonly controllingPrincipalRefs: readonly string[];
  readonly commercialObjective: string;
  readonly requestedService: AgentCapabilityServiceCategory;
  readonly requiredPerformanceCriteria: readonly string[];
  readonly permittedBudgetMinor: bigint;
  readonly permittedCurrencies: readonly string[];
  readonly authorizedCounterpartyRefs: readonly string[];
  readonly negotiationConstraints: readonly string[];
  readonly negotiationDeadline: string;
  readonly maxNegotiationRounds: number;
  readonly requiredApprovalRefs: readonly string[];
  readonly lifecycleState: NegotiationLifecycleState;
  readonly commitmentPhase: NegotiationCommitmentPhase;
  readonly roundCount: number;
  readonly createdAt: string;
};

/** Confidential — never auto-disclosed in negotiation messages. */
export type PrincipalReservationPrice = {
  readonly sessionId: string;
  readonly maxWillingnessToPayMinor: bigint;
  readonly currency: string;
};

export type CommercialQuote = {
  readonly quoteId: string;
  readonly providerAgentRef: string;
  readonly serviceCapabilityRef: string;
  readonly priceMinor: bigint;
  readonly currency: string;
  readonly availableCapacity: string;
  readonly deliverySchedule: string;
  readonly quoteExpiresAt: string;
  readonly contractualConditionRefs: readonly string[];
  readonly requiredEvidenceRefs: readonly string[];
  readonly quoteCommitmentId: string;
  readonly signatureHex: string;
};

export type NegotiationMessagePayload = {
  readonly payloadSchema: 'sunrey.sff3.emp.agent-negotiation.v1';
  readonly negotiationKind: NegotiationMessageKind;
  readonly sessionId: string;
  readonly round: number;
  readonly commitmentPhase: NegotiationCommitmentPhase;
  readonly bodyUtf8: string | null;
  readonly structuredFields: Record<string, unknown>;
};

export type NegotiationEmpBinding = {
  readonly negotiationKind: NegotiationMessageKind;
  readonly economicMessageType: EconomicMessageType;
};

export type OfferEvaluationCriteria = {
  readonly maxTotalCostMinor: bigint;
  readonly minServiceQualityScore: number;
  readonly maxDeliveryHours: number;
  readonly minProviderReliability: number;
  readonly requiredSecurityCharacteristics: readonly string[];
  readonly minCapacityUnits: number;
  readonly maxContractualRiskScore: number;
  readonly maxSettlementRiskScore: number;
  readonly maxCounterpartyConcentration: number;
};

export type ScoredCommercialOffer = {
  readonly quote: CommercialQuote;
  readonly eligible: boolean;
  readonly refusalCodes: readonly string[];
  readonly totalCostMinor: bigint;
  readonly serviceQualityScore: number;
  readonly deliveryHours: number;
  readonly providerReliability: number;
  readonly capacityUnits: number;
  readonly contractualRiskScore: number;
  readonly settlementRiskScore: number;
  readonly compositeScore: number;
  readonly strategyId: string;
};

export type NegotiationStrategyId =
  | 'DETERMINISTIC_SCORING'
  | 'CONSTRAINED_OPTIMIZATION'
  | 'MULTI_ATTRIBUTE_UTILITY'
  | 'BOUNDED_COUNTEROFFER'
  | 'COMPETITIVE_RFQ'
  | 'RULE_CONCESSION';

export type ConflictOfInterestDisclosure = {
  readonly disclosingAgentRef: string;
  readonly relatedPartyRefs: readonly string[];
  readonly affiliationRefs: readonly string[];
  readonly disclosedAt: string;
};

export type NegotiationResourceBudget = {
  readonly sessionId: string;
  readonly modelCallsUsed: number;
  readonly tokensUsed: number;
  readonly networkRequestsUsed: number;
  readonly startedAtMs: number;
  readonly counterpartyInteractions: number;
  readonly computationalUnitsUsed: number;
};

export type NegotiationDecisionEvidence = {
  readonly sessionId: string;
  readonly modelVersion: string;
  readonly policyVersion: string;
  readonly selectedOfferQuoteId: string | null;
  readonly strategyId: NegotiationStrategyId;
  readonly inputCommitmentId: string;
  readonly decisionAt: string;
};

export type AtlasFirewallNegotiationPort = {
  readonly evaluateProposal: (input: {
    readonly session: StructuredNegotiationSession;
    readonly amountMinor: bigint;
    readonly currency: string;
    readonly counterpartyRef: string;
    readonly actionClass: 'COMMERCIAL_PROPOSAL' | 'ACCEPTANCE_PROPOSAL';
  }) => { readonly decision: 'ALLOW_PROPOSAL' | 'REFUSE'; readonly refusalCodes: readonly string[] };
};

export type HeliosNegotiationStrategyPort = {
  readonly compareOffers: (input: {
    readonly offers: readonly ScoredCommercialOffer[];
    readonly criteria: OfferEvaluationCriteria;
    readonly sanitizedObjective: string;
  }) => { readonly rankedQuoteIds: readonly string[]; readonly rationale: string };
  readonly proposeCounteroffer: (input: {
    readonly quote: CommercialQuote;
    readonly permittedBudgetMinor: bigint;
    readonly round: number;
  }) => { readonly counterPriceMinor: bigint; readonly rationale: string } | null;
};