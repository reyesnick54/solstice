import type { UtcInstant } from '@solstice/domain';

import type { COMMERCE_TASK_LIFECYCLE_STATES, DISCOVERABLE_SERVICE_CATEGORIES } from './constants.ts';

export type CommerceTaskLifecycleState = (typeof COMMERCE_TASK_LIFECYCLE_STATES)[number];
export type DiscoverableServiceCategory = (typeof DISCOVERABLE_SERVICE_CATEGORIES)[number];

export type HeliosEconomicParticipantProfile = {
  readonly agentIdentityRef: string;
  readonly controllingPrincipalRef: string;
  readonly communicationIdentityRef: string;
  readonly permittedServiceCategories: readonly DiscoverableServiceCategory[];
  readonly permittedCounterpartyRefs: readonly string[];
  readonly commercialObjectives: readonly string[];
  readonly approvedFinancialLimits: Readonly<Record<string, bigint>>;
  readonly authorizedNegotiationCapabilities: readonly string[];
  readonly authorizedInformationAccess: readonly string[];
  readonly relevantJurisdictions: readonly string[];
  readonly requiredApprovals: readonly string[];
  readonly credentialExpiresAt: UtcInstant;
  readonly revocationStatus: 'ACTIVE' | 'REVOKED' | 'SUSPENDED';
};

export type NegotiationPreferences = {
  readonly maximumApprovedExpenditureMinor: bigint;
  readonly minimumServiceQualityScore: number;
  readonly requiredDeliveryDeadline: UtcInstant;
  readonly preferredProviderRefs: readonly string[];
  readonly restrictedCounterpartyRefs: readonly string[];
  readonly requiredSecurityQualificationRefs: readonly string[];
  readonly commercialRiskTolerance: 'LOW' | 'MEDIUM' | 'HIGH';
  readonly environmentalCriteriaRefs?: readonly string[];
};

export type CommercialMandate = {
  readonly mandateId: string;
  readonly principalRef: string;
  readonly agentRef: string;
  readonly kind: 'SINGLE_USE' | 'RECURRING' | 'RESOURCE_SPECIFIC' | 'COUNTERPARTY_SPECIFIC';
  readonly aggregateSpendingLimitMinor: bigint;
  readonly maxContractDurationHours: number;
  readonly permittedCounterpartyRefs: readonly string[];
  readonly resourceScopeRef?: string;
  readonly escalationThresholdMinor: bigint;
  readonly expiresAt: UtcInstant;
  readonly revoked: boolean;
};

export type EconomicOpportunityRef = {
  readonly opportunityId: string;
  readonly providerIdentityRef: string;
  readonly serviceCategory: DiscoverableServiceCategory;
};

export type EconomicOpportunityAssessment = {
  readonly opportunityRef: EconomicOpportunityRef;
  readonly providerIdentityRef: string;
  readonly commercialObjective: string;
  readonly expectedCostMinor: bigint;
  readonly expectedBenefitSummary: string;
  readonly serviceQualityScore: number;
  readonly deliveryFeasibility: 'FEASIBLE' | 'MARGINAL' | 'INFEASIBLE';
  readonly resourceAvailability: 'AVAILABLE' | 'LIMITED' | 'UNAVAILABLE';
  readonly counterpartyRisk: 'LOW' | 'MEDIUM' | 'HIGH';
  readonly requiredFinancialResourcesMinor: bigint;
  readonly applicableRestrictions: readonly string[];
  readonly supportingEvidenceRefs: readonly string[];
  readonly uncertainty: 'LOW' | 'MEDIUM' | 'HIGH';
};

export type CommercialQuotation = {
  readonly quoteId: string;
  readonly providerRef: string;
  readonly priceMinor: bigint;
  readonly currency: string;
  readonly deliveryHours: number;
  readonly qualityScore: number;
  readonly signatureValid: boolean;
};

export type BoundedCounteroffer = {
  readonly quoteId: string;
  readonly proposedPriceMinor: bigint;
  readonly rationale: string;
};

export type ProposedCommercialTerms = {
  readonly termsId: string;
  readonly providerRef: string;
  readonly priceMinor: bigint;
  readonly currency: string;
  readonly deliveryDeadline: UtcInstant;
  readonly nonBinding: true;
};

export type HeliosAutonomousCommerceTask = {
  readonly taskId: string;
  readonly agentRef: string;
  readonly principalRef: string;
  readonly objective: string;
  readonly lifecycleState: CommerceTaskLifecycleState;
  readonly createdAt: UtcInstant;
  readonly updatedAt: UtcInstant;
  readonly computationalBudgetUnits: number;
  readonly computationalUnitsConsumed: number;
  readonly financialBudgetMinor: bigint;
  readonly financialCommittedMinor: bigint;
  readonly selectedProviderRef: string | null;
  readonly performanceDigest: string | null;
};

export type AutonomousCommercePerformanceAttribution = {
  readonly taskId: string;
  readonly costSavingsAgainstBaselineMinor: bigint;
  readonly quotationQualityScore: number;
  readonly negotiationEffectivenessScore: number;
  readonly resourceAcquisitionSuccess: boolean;
  readonly deliveryQualityScore: number;
  readonly settlementCompleted: boolean;
  readonly constraintCompliance: boolean;
  readonly computationalExpenditureUnits: number;
};

export type CommerceOversightSnapshot = {
  readonly task: HeliosAutonomousCommerceTask;
  readonly negotiationRound: number;
  readonly quotationsCollected: number;
  readonly pendingAuthorization: boolean;
  readonly approvedBudgetMinor: bigint;
  readonly mandateRevoked: boolean;
  readonly evidenceRefs: readonly string[];
};

export type EnterpriseGpuProcurementResult = {
  readonly taskId: string;
  readonly stepsCompleted: readonly string[];
  readonly selectedProviderRef: string | null;
  readonly finalPriceMinor: bigint | null;
  readonly agreementApproved: boolean;
  readonly capacityReserved: boolean;
  readonly deliveryVerified: boolean;
  readonly settlementAuthorized: boolean;
  readonly verReceiptRef: string | null;
  readonly performance: AutonomousCommercePerformanceAttribution;
  readonly requiresHumanExecutionAuthority: true;
};