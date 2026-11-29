import type { ActionIntent } from '@solstice/permissions';

import type { CanonicalEconomicTerms } from '../proof-of-economic-intent/types.ts';
import type { EconomicConversationFinancialStatus } from './constants.ts';
import type { ExtractedFinancialTerms } from './financial-terms.ts';

export type EconomicConversationTransactionContext = {
  readonly correlationId: string;
  readonly conversationRef: string;
  readonly economicMessageRef: string;
  readonly originatingParticipantRef: string;
  readonly intendedCounterpartyRef: string;
  readonly commercialAgreementRef: string | null;
  readonly invoiceRef: string | null;
  readonly proofOfEconomicIntentRef: string | null;
  readonly candidateActionIntent: ActionIntent | null;
  readonly applicablePolicyRef: string | null;
  readonly independentExecutionAuthorizationRef: string | null;
  readonly paymentQuotationRef: string | null;
  readonly financialReservationRef: string | null;
  readonly settlementCapsuleRef: string | null;
  readonly deliveryEvidenceRef: string | null;
  readonly settlementCertificateRef: string | null;
  readonly economicReceiptRef: string | null;
  readonly financialStatus: EconomicConversationFinancialStatus;
  readonly communicationStatus: string;
  readonly extractedTerms: ExtractedFinancialTerms | null;
  readonly isOrchestrationOnly: true;
  readonly updatedAt: string;
};

export type UserAuthorizationView = {
  readonly requestingPartyRef: string;
  readonly receivingPartyRef: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly feesMinor: string;
  readonly exchangeRate: string | null;
  readonly fundingSourceRef: string;
  readonly transactionPurpose: string;
  readonly contractualConditions: readonly string[];
  readonly materialRisks: readonly string[];
  readonly notAiSummaryOnly: true;
  readonly termsCommitmentId: string;
};

export type PrivacyAwareFinancialSlice = {
  readonly correlationId: string;
  readonly messageType: string;
  readonly extractedTerms: ExtractedFinancialTerms;
  readonly proofOfEconomicIntentRef: string | null;
  readonly excludesConversationPlaintext: true;
};

export type GatewayInboundKind =
  | 'HUMAN_PAYMENT_REQUEST'
  | 'SIGNED_INVOICE'
  | 'MERCHANT_PAYMENT_REQUEST'
  | 'ENTERPRISE_COMMERCIAL_AGREEMENT'
  | 'AGENT_COMMERCIAL_PROPOSAL'
  | 'MACHINE_SERVICE_REQUEST'
  | 'PRODUCTIVE_CAPACITY_RESERVATION'
  | 'VERIFIED_DELIVERY_MILESTONE';

export type EconomicActionSubmissionStage =
  | 'MESSAGE_AUTHENTICATION'
  | 'ECONOMIC_SCHEMA_VALIDATION'
  | 'COMMUNICATION_FIREWALL'
  | 'PEI_VERIFICATION'
  | 'CANDIDATE_ACTIONINTENT'
  | 'COMPLIANCE_EVALUATION'
  | 'RISK_EVALUATION'
  | 'SPENDABILITY_EVALUATION'
  | 'INDEPENDENT_APPROVALS'
  | 'FINANCIAL_RESERVATION'
  | 'EXECUTION_AUTHORIZATION'
  | 'SETTLEMENT_CAPSULE_EXECUTION';

export type EconomicActionSubmissionResult =
  | {
      readonly ok: true;
      readonly context: EconomicConversationTransactionContext;
      readonly stagesCompleted: readonly EconomicActionSubmissionStage[];
      readonly executionAuthorityDigest: string | null;
    }
  | {
      readonly ok: false;
      readonly failedStage: EconomicActionSubmissionStage;
      readonly code: string;
      readonly financialStatus: EconomicConversationFinancialStatus;
    };

export type PeiVerificationPort = {
  readonly verify: (input: {
    readonly proofId: string;
    readonly economicTerms: CanonicalEconomicTerms;
  }) => { readonly eligible: boolean; readonly reasons: readonly string[] };
};

export type KernelSubmissionPort = {
  readonly submit: (intent: ActionIntent) => {
    readonly status: string;
    readonly executionAuthorityDigest: string | null;
  };
};

export type PrismQuotationPort = {
  readonly quote: (input: {
    readonly terms: ExtractedFinancialTerms;
    readonly correlationId: string;
  }) => { readonly quotationRef: string; readonly eligibleRoutes: readonly string[] };
};

export type EscExecutionPort = {
  readonly createCapsule: (input: {
    readonly proofId: string;
    readonly actionIntentId: string;
    readonly quotationRef: string;
  }) => { readonly capsuleRef: string };
  readonly reserve: (capsuleRef: string) => { readonly reservationRef: string };
  readonly executeSimulated: (
    capsuleRef: string,
    executionAuthorityDigest: string,
  ) => { readonly executedAt: string };
};

export type AtlasSettlementPort = {
  readonly verifySpendability: (amountMinor: string) => { readonly eligible: boolean };
  readonly issueCertificate: (capsuleRef: string) => { readonly certificateRef: string };
  readonly reconcile: (certificateRef: string) => { readonly reconciled: boolean };
};

export type AgentFirewallPort = {
  readonly evaluateMandate: (input: {
    readonly agentRef: string;
    readonly mandateRef: string | null;
    readonly actionType: string;
  }) => { readonly permitted: boolean; readonly reason: string | null };
};