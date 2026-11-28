import type { UtcInstant } from '../../../domain/src/time.ts';
import type { AgentActionClass } from '../taxonomy.ts';

export const AGENT_SECURITY_QUALIFICATIONS = [
  'QUALIFIED',
  'PROVISIONAL',
  'SUSPENDED',
  'REVOKED',
] as const;

export type AgentSecurityQualification = (typeof AGENT_SECURITY_QUALIFICATIONS)[number];

/** Verifiable institutional agent identity — not Execution Authority. */
export type AgentFinancialIdentity = {
  readonly agentId: string;
  readonly controllingPrincipalId: string;
  readonly institutionId: string;
  readonly customerRelationshipRef: string;
  readonly operatorId: string;
  readonly modelProvenance: string | null;
  readonly runtimeProvenance: string | null;
  readonly credentialRefs: readonly string[];
  readonly communicationKeyIds: readonly string[];
  readonly financialSigningKeyId: null;
  readonly custodyKeyId: null;
  readonly permittedCapabilities: readonly string[];
  readonly credentialExpiresAt: UtcInstant;
  readonly revoked: boolean;
  readonly securityQualification: AgentSecurityQualification;
  readonly identityHash: string;
};

export type InstitutionalAgentFinancialMandate = {
  readonly mandateId: string;
  readonly agentId: string;
  readonly institutionId: string;
  readonly controllingPrincipalId: string;
  readonly permittedActions: readonly AgentActionClass[];
  readonly permittedAccountRefs: readonly string[];
  readonly permittedCurrencies: readonly string[];
  readonly permittedInstrumentRefs: readonly string[];
  readonly approvedCounterpartyRefs: readonly string[];
  readonly perTransactionLimitMinor: bigint;
  readonly dailyAggregateLimitMinor: bigint;
  readonly periodicAggregateLimitMinor: bigint;
  readonly maxExposureMinor: bigint;
  readonly requiresHumanApproval: boolean;
  readonly requiredEvidenceKinds: readonly string[];
  readonly operatingWindowsUtc: readonly { readonly startHour: number; readonly endHour: number }[];
  readonly expiresAt: UtcInstant;
  readonly revoked: boolean;
  readonly delegationRestricted: true;
  readonly mandateHash: string;
  readonly policyRef: string;
};

export type AgentCapabilityAudience = {
  readonly agentId: string;
  readonly institutionId: string;
  readonly accountRef: string;
  readonly operationId: string;
};

export type AgentCapabilityCredential = {
  readonly credentialId: string;
  readonly audience: AgentCapabilityAudience;
  readonly permittedAction: AgentActionClass;
  readonly issuedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly nonce: string;
  readonly signatureHex: string;
};

export type TransactionBoundTerms = {
  readonly authorizationId: string;
  readonly agentId: string;
  readonly institutionId: string;
  readonly accountRef: string;
  readonly recipientRef: string;
  readonly amountMinor: bigint;
  readonly currency: string;
  readonly assetRef: string;
  readonly purposeCode: string;
  readonly economicActionType: string;
  readonly expiresAt: UtcInstant;
  readonly termsHash: string;
  readonly bindingSignatureHex: string;
};

export type AgentConsequentialActionRequest = {
  readonly requestId: string;
  readonly identity: AgentFinancialIdentity;
  readonly mandate: InstitutionalAgentFinancialMandate;
  readonly capabilityCredential: AgentCapabilityCredential | null;
  readonly amountMinor: bigint;
  readonly currency: string;
  readonly assetRef: string;
  readonly recipientRef: string;
  readonly counterpartyRef: string;
  readonly accountRef: string;
  readonly purposeCode: string;
  readonly economicActionType: string;
  readonly jurisdiction: string;
  readonly humanApprovalPresent: boolean;
  readonly evidenceRefs: readonly string[];
  readonly modelRationale: string | null;
  readonly submittedAt: UtcInstant;
  readonly requestExpiresAt: UtcInstant;
  readonly replayNonce: string;
};

export const AGENT_FIREWALL_DECISIONS = ['ALLOW_PROPOSAL', 'REFUSE'] as const;
export type AgentFirewallDecision = (typeof AGENT_FIREWALL_DECISIONS)[number];

export type AgentFirewallRefusalCode =
  | 'AGENT_IDENTITY_INVALID'
  | 'AGENT_REVOKED'
  | 'MANDATE_INVALID'
  | 'MANDATE_EXPIRED'
  | 'MANDATE_REVOKED'
  | 'CAPABILITY_AUDIENCE_MISMATCH'
  | 'CAPABILITY_REPLAY'
  | 'CAPABILITY_EXPIRED'
  | 'CROSS_TENANT_REUSE'
  | 'ACCOUNT_NOT_PERMITTED'
  | 'CURRENCY_NOT_PERMITTED'
  | 'COUNTERPARTY_NOT_PERMITTED'
  | 'LIMIT_EXCEEDED'
  | 'PRINCIPAL_AGGREGATE_EXCEEDED'
  | 'EXPOSURE_EXCEEDED'
  | 'HUMAN_APPROVAL_REQUIRED'
  | 'EVIDENCE_INSUFFICIENT'
  | 'JURISDICTION_DENIED'
  | 'PROMPT_INJECTION'
  | 'BENEFICIARY_SUBSTITUTION'
  | 'TRANSACTION_TERMS_MISMATCH'
  | 'EMERGENCY_ISOLATION'
  | 'DELEGATION_FORBIDDEN'
  | 'TOOL_BYPASS'
  | 'SPENDABILITY_DENIED'
  | 'INSTITUTIONAL_POLICY_DENIED'
  | 'FRAUD_CONTROL'
  | 'RISK_LIMIT';

export type AgentFirewallEvaluation = {
  readonly decision: AgentFirewallDecision;
  readonly refusalCodes: readonly AgentFirewallRefusalCode[];
  readonly transactionBound: TransactionBoundTerms | null;
  readonly reservationId: string | null;
  readonly evidenceRecordId: string;
  readonly evaluatedAt: UtcInstant;
  readonly contentHash: string;
};

export type AgentPassportDisclosure = {
  readonly agentId: string;
  readonly institutionId: string;
  readonly securityQualification: AgentSecurityQualification;
  readonly permittedCapabilities: readonly string[];
  readonly credentialExpiresAt: UtcInstant;
  readonly revoked: boolean;
  readonly mandateExpiresAt: UtcInstant | null;
  readonly grantsExecutionAuthority: false;
  readonly grantsFinancialSigning: false;
};

export type BehaviorSignalKind =
  | 'UNUSUAL_FREQUENCY'
  | 'UNEXPECTED_BENEFICIARY'
  | 'AMOUNT_SPIKE'
  | 'REPEATED_REFUSALS'
  | 'MANDATE_EDGE_ATTEMPT'
  | 'UNEXPECTED_TOOL'
  | 'ABNORMAL_ACCESS'
  | 'INJECTION_PATTERN'
  | 'PRIVILEGE_ESCALATION';

export type BehaviorSignal = {
  readonly kind: BehaviorSignalKind;
  readonly detail: string;
  readonly at: UtcInstant;
};