import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { DecisionStatus } from '../../../../permissions/src/decision.ts';
import type { PolicyPredicate } from '../predicates.ts';
import type {
  AgentCapability,
  AgentQualification,
  ForbiddenImpcMutation,
  GovernanceActorKind,
  ImpcReasonCode,
  InstitutionalPolicyLifecycle,
  MandatoryPolicyLayer,
} from './taxonomy.ts';
import { IMPC_SCHEMA_VERSION } from './taxonomy.ts';

export type TransactionLimit = {
  readonly limitId: string;
  readonly description: string;
  readonly currency: string;
  readonly maxMinorUnits: string;
  readonly window: 'PER_TRANSACTION' | 'DAILY' | 'MONTHLY';
};

export type AggregateTransactionLimit = {
  readonly limitId: string;
  readonly description: string;
  readonly equivalentCurrency: string;
  readonly maxMinorUnits: string;
  readonly window: 'DAILY' | 'MONTHLY';
  readonly fxValuationSourceId: string;
};

export type AgentAuthorizationRule = {
  readonly qualification: AgentQualification;
  readonly capability: AgentCapability;
  readonly forbiddenSelfApproval: true;
};

export type ApprovalRequirement = {
  readonly requirementId: string;
  readonly description: string;
  readonly independentApprovalAboveMinorUnits: string;
  readonly currency: string;
  readonly approverClasses: readonly string[];
};

export type ExceptionHandlingRule = {
  readonly ruleId: string;
  readonly description: string;
  readonly predicate: PolicyPredicate;
  readonly effect: 'BLOCK' | 'REQUIRE_MANUAL_REVIEW';
  readonly reasonCode: ImpcReasonCode;
};

export type CounterpartyRestriction = {
  readonly restrictionId: string;
  readonly allowedBeneficiaryClasses: readonly string[];
  readonly blockUnknownCounterparties: boolean;
};

export type InstitutionalPolicyManifest = {
  readonly schemaVersion: typeof IMPC_SCHEMA_VERSION;
  readonly institutionId: string;
  readonly policyId: string;
  readonly policyVersion: string;
  readonly effectiveFrom: UtcInstant;
  readonly effectiveUntil: UtcInstant | null;
  readonly applicableJurisdictions: readonly string[];
  readonly accountClassifications: readonly string[];
  readonly authorizedProducts: readonly string[];
  readonly authorizedFinancialActions: readonly string[];
  readonly authorizedSettlementRails: readonly string[];
  readonly permittedCurrencies: readonly string[];
  readonly counterpartyRestrictions: readonly CounterpartyRestriction[];
  readonly transactionLimits: readonly TransactionLimit[];
  readonly aggregateTransactionLimits: readonly AggregateTransactionLimit[];
  readonly agentAuthorizationRules: readonly AgentAuthorizationRule[];
  readonly requiredEvidenceStandards: readonly string[];
  readonly approvalRequirements: readonly ApprovalRequirement[];
  readonly exceptionHandlingRules: readonly ExceptionHandlingRule[];
  readonly governanceApprovalReferences: readonly string[];
  readonly forbiddenMutations: readonly ForbiddenImpcMutation[];
  readonly rejectStaleInstitutionalState: boolean;
  readonly institutionalStateMaxAgeMs: number;
};

export type CompiledInstitutionalRule = {
  readonly ruleId: string;
  readonly policyVersion: string;
  readonly predicate: PolicyPredicate;
  readonly effect: DecisionStatus;
  readonly reasonCode: ImpcReasonCode;
  readonly restrictOnly: true;
};

export type CompiledInstitutionalPolicy = {
  readonly institutionId: string;
  readonly policyId: string;
  readonly policyVersion: string;
  readonly manifest: InstitutionalPolicyManifest;
  readonly contentHash: string;
  readonly compiledAt: UtcInstant;
  readonly rules: readonly CompiledInstitutionalRule[];
  readonly structuralPredicates: readonly PolicyPredicate[];
};

export type InstitutionalPolicyRecord = {
  readonly recordId: string;
  readonly manifest: InstitutionalPolicyManifest;
  readonly compiled: CompiledInstitutionalPolicy | null;
  readonly lifecycle: InstitutionalPolicyLifecycle;
  readonly lifecycleUpdatedAt: UtcInstant;
  readonly approvalRefs: readonly string[];
  readonly supersededBy: string | null;
  readonly contentHash: string | null;
};

export type InstitutionalPolicyValidationResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reasonCodes: readonly ImpcReasonCode[]; readonly details: readonly string[] };

export type InstitutionalTransactionFacts = {
  readonly actionType: string;
  readonly currency: string;
  readonly minorUnits: bigint;
  readonly settlementRail: string;
  readonly beneficiaryClass: string;
  readonly beneficiaryKnown: boolean;
  readonly jurisdiction: string;
  readonly accountClass: string;
  readonly productId: string;
  readonly agentQualification?: AgentQualification;
  readonly agentActorId?: string;
  readonly agentSelfApproving?: boolean;
  readonly institutionalStateAgeMs?: number;
  readonly dailySpentMinorUnits?: bigint;
  readonly fxValuationAsOf?: UtcInstant;
  readonly fxValuationStale?: boolean;
  readonly fxValuationAvailable?: boolean;
};

export type LayerDecision = {
  readonly layer: MandatoryPolicyLayer;
  readonly decision: DecisionStatus;
  readonly reasonCodes: readonly string[];
  readonly policyVersion: string | null;
  readonly policyHash: string | null;
};

export type InstitutionalPolicyEvaluationResult = {
  readonly decision: DecisionStatus;
  readonly reasonCodes: readonly ImpcReasonCode[];
  readonly layerDecisions: readonly LayerDecision[];
  readonly policyCommitment: PolicyVersionCommitment | null;
  readonly simulation: boolean;
};

export type PolicyVersionCommitment = {
  readonly institutionId: string;
  readonly policyId: string;
  readonly policyVersion: string;
  readonly contentHash: string;
  readonly evidenceStandardRefs: readonly string[];
  readonly committedAt: UtcInstant;
};

export type GovernanceApprovalInput = {
  readonly recordId: string;
  readonly actorId: string;
  readonly actorKind: GovernanceActorKind;
  readonly approvalReference: string;
  readonly approvedAt: UtcInstant;
};

export type InstitutionalAdminCommand =
  | { readonly kind: 'CREATE_DRAFT'; readonly manifest: InstitutionalPolicyManifest; readonly at: UtcInstant }
  | { readonly kind: 'VALIDATE'; readonly recordId: string; readonly at: UtcInstant }
  | { readonly kind: 'SUBMIT_FOR_APPROVAL'; readonly recordId: string; readonly at: UtcInstant }
  | { readonly kind: 'APPROVE'; readonly input: GovernanceApprovalInput }
  | { readonly kind: 'SCHEDULE'; readonly recordId: string; readonly at: UtcInstant }
  | { readonly kind: 'ACTIVATE'; readonly recordId: string; readonly actorId: string; readonly actorKind: GovernanceActorKind; readonly at: UtcInstant }
  | { readonly kind: 'SUSPEND'; readonly recordId: string; readonly at: UtcInstant }
  | { readonly kind: 'REVOKE'; readonly recordId: string; readonly at: UtcInstant }
  | { readonly kind: 'ROLLBACK'; readonly recordId: string; readonly targetVersion: string; readonly at: UtcInstant };

export type PolicyImpactCategory =
  | 'PERMITTED_TRANSACTION_TYPES'
  | 'SPENDING_LIMITS'
  | 'AGENT_PERMISSIONS'
  | 'COUNTERPARTY_RESTRICTIONS'
  | 'EVIDENCE_REQUIREMENTS'
  | 'SETTLEMENT_ELIGIBILITY'
  | 'JURISDICTIONAL_AVAILABILITY';

export type PolicyImpactChange = {
  readonly category: PolicyImpactCategory;
  readonly description: string;
  readonly before: string;
  readonly after: string;
};

export type PolicyImpactReport = {
  readonly policyId: string;
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly changes: readonly PolicyImpactChange[];
};