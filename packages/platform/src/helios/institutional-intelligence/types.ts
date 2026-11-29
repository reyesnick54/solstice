import type { UtcInstant } from '@solstice/domain';
import type { ActionIntent } from '@solstice/permissions';
import type {
  ConfidenceClass,
  ModelDeploymentStatus,
  RecommendationActionKind,
  TreasuryScenarioKind,
} from './taxonomy.ts';
import type { InstitutionalTreasuryState, TreasuryRecommendation } from '../institutional-treasury/types.ts';

export type InstitutionalIntelligenceContext = {
  readonly contextId: string;
  readonly institutionId: string;
  readonly authorizedPrincipalId: string;
  readonly agentMandateRef: string;
  readonly authorizedFinancialAccounts: readonly string[];
  readonly verifiedFinancialStateRefs: readonly string[];
  readonly accountBalanceFreshnessMs: bigint;
  readonly institutionalPolicyVersion: string;
  readonly treasuryObligations: readonly {
    readonly obligationRef: string;
    readonly currency: string;
    readonly amountMinor: bigint;
    readonly dueAt: UtcInstant;
  }[];
  readonly currencyExposure: InstitutionalTreasuryState['currencyExposure'];
  readonly liquidityExposure: Readonly<Record<string, bigint>>;
  readonly settlementProviderAvailability: readonly {
    readonly providerId: string;
    readonly currency: string;
    readonly available: boolean;
    readonly stale: boolean;
  }[];
  readonly counterpartyExposure: InstitutionalTreasuryState['counterpartyExposure'];
  readonly pendingFinancialActions: readonly string[];
  readonly riskRestrictions: readonly string[];
  readonly assembledAt: UtcInstant;
  readonly simulationOnly: true;
};

export type VerifiedFinancialContextBundle = {
  readonly sourceFinancialRefs: readonly string[];
  readonly evidenceTimestamp: UtcInstant;
  readonly verificationStatus: 'VERIFIED' | 'STALE' | 'UNVERIFIED';
  readonly assumptions: readonly { readonly key: string; readonly value: string }[];
  readonly modelVersion: string;
  readonly applicablePolicyRef: string;
  readonly knownUncertainty: string;
  readonly missingInformation: readonly string[];
};

export type InstitutionalFinancialRecommendation = {
  readonly recommendationId: string;
  readonly institutionId: string;
  readonly actionKind: RecommendationActionKind;
  readonly proposedAction: string;
  readonly financialAmountMinor: bigint;
  readonly currency: string;
  readonly expectedBenefitMinor: bigint;
  readonly estimatedCostMinor: bigint;
  readonly associatedRisk: readonly string[];
  readonly alternativeActions: readonly string[];
  readonly supportingEvidence: VerifiedFinancialContextBundle;
  readonly assumptions: readonly { readonly key: string; readonly value: string }[];
  readonly confidenceClass: ConfidenceClass;
  readonly requiredApproval: 'SINGLE' | 'DUAL' | 'BOTH' | 'SUPERVISORY';
  readonly expiresAt: UtcInstant;
  readonly grantsExecutionAuthority: false;
  readonly heliosMayNotExecute: true;
  readonly intentCandidate: ActionIntent | null;
};

export type RecommendationEvaluationResult = {
  readonly recommendationId: string;
  readonly eligible: boolean;
  readonly policyOverride: boolean;
  readonly blockers: readonly string[];
  readonly rankingScore: number;
  readonly expectedFinancialBenefitMinor: bigint;
  readonly operationalFeasibility: 'FEASIBLE' | 'INFEASIBLE' | 'CONDITIONAL';
};

export type TreasuryScenarioComparison = {
  readonly scenario: TreasuryScenarioKind;
  readonly estimatedCostMinor: bigint;
  readonly estimatedRiskBps: number;
  readonly liquidityPreservationBps: number;
  readonly narrative: string;
};

export type AnomalyInvestigationSignal = {
  readonly signalId: string;
  readonly institutionId: string;
  readonly signalClass: import('./taxonomy.ts').AnomalySignalClass;
  readonly severity: 'LOW' | 'MEDIUM' | 'HIGH';
  readonly investigativeOnly: true;
  readonly notProofOfMisconduct: true;
  readonly description: string;
  readonly evidenceRefs: readonly string[];
  readonly detectedAt: UtcInstant;
};

export type ModelRiskRecord = {
  readonly modelId: string;
  readonly registryRef: string;
  readonly deploymentStatus: ModelDeploymentStatus;
  readonly version: string;
  readonly performanceBaselineBps: number;
  readonly driftDetected: boolean;
  readonly evaluationResultRef: string | null;
  readonly knownLimitations: readonly string[];
  readonly rollbackAvailable: boolean;
  readonly independentApprovalRequired: boolean;
};

export type InstitutionalIntelligenceRun = {
  readonly runId: string;
  readonly context: InstitutionalIntelligenceContext;
  readonly treasuryRun: import('../institutional-treasury/types.ts').InstitutionalTreasuryRun;
  readonly competingRecommendations: readonly InstitutionalFinancialRecommendation[];
  readonly preferredRecommendation: InstitutionalFinancialRecommendation | null;
  readonly evaluationResults: readonly RecommendationEvaluationResult[];
  readonly anomalySignals: readonly AnomalyInvestigationSignal[];
  readonly scenarioComparisons: readonly TreasuryScenarioComparison[];
  readonly modelRisk: readonly ModelRiskRecord[];
  readonly shadowMode: true;
  readonly dashboardContract: import('./dashboard-contracts.ts').InstitutionalIntelligenceDashboard;
  readonly qualificationMarker: typeof import('./taxonomy.ts').HELIOS_SFF3_051_QUALIFIED | typeof import('./taxonomy.ts').HELIOS_SFF3_051_BLOCKED;
};

export type TreasuryRecommendationSource = TreasuryRecommendation;