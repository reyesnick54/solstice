import type { UtcInstant } from '../../../domain/src/time.ts';
import type { Money } from '../../../money/src/money.ts';
import type { RouteRecommendation } from '../prism-route-optimizer/types.ts';
import type {
  AmountGuaranteeClass,
  ComplianceControlKind,
  CorridorActivationStatus,
  InternationalPaymentStatus,
  SettlementRailKind,
} from './taxonomy.ts';

export type RegulatoryControlRef = {
  readonly controlId: string;
  readonly jurisdiction: string;
  readonly status: 'RESEARCH_REQUIRED' | 'SIMULATION_ONLY';
};

export type CorridorProviderCapabilityManifest = {
  readonly manifestId: string;
  readonly providerId: string;
  readonly originJurisdiction: string;
  readonly destinationJurisdiction: string;
  readonly sourceCurrency: string;
  readonly destinationCurrency: string;
  readonly fundingMethods: readonly string[];
  readonly payoutMethods: readonly string[];
  readonly settlementInstruments: readonly string[];
  readonly railKinds: readonly SettlementRailKind[];
  readonly simulationOnly: true;
};

export type InternationalPaymentCorridorRecord = {
  readonly corridorId: string;
  readonly originJurisdiction: string;
  readonly destinationJurisdiction: string;
  readonly sourceCurrency: string;
  readonly destinationCurrency: string;
  readonly eligibleFundingMethods: readonly string[];
  readonly eligiblePayoutMethods: readonly string[];
  readonly approvedFinancialProviders: readonly string[];
  readonly permittedSettlementInstruments: readonly string[];
  readonly transactionPurposeRestrictions: readonly string[];
  readonly regulatoryControls: readonly RegulatoryControlRef[];
  readonly minimumTransferMinor: bigint;
  readonly maximumTransferMinor: bigint;
  readonly settlementOperatingSchedules: readonly string[];
  readonly liquidityRequirementsMinor: bigint;
  readonly requiredComplianceEvidence: readonly ComplianceControlKind[];
  readonly activationStatus: CorridorActivationStatus;
  readonly capabilityManifests: readonly CorridorProviderCapabilityManifest[];
  readonly pricingSimulationOnly: true;
};

export type SenderIdentityRef = {
  readonly customerId: string;
  readonly legalEntityId: string;
  readonly verifiedAt: UtcInstant;
};

export type BeneficiaryIdentityRef = {
  readonly beneficiaryId: string | null;
  readonly verifiedReference: string | null;
  readonly destinationCountry: string;
  readonly legalName: string;
};

export type ComplianceEvidenceBundle = {
  readonly evidenceRefs: readonly string[];
  readonly sanctionsCleared: boolean;
  readonly amlCleared: boolean;
  readonly travelRuleSatisfied: boolean;
  readonly purposeCode: string;
};

export type InternationalPaymentIntent = {
  readonly schemaVersion: typeof import('./constants.ts').INTERNATIONAL_PAYMENT_INTENT_SCHEMA;
  readonly intentId: string;
  readonly sender: SenderIdentityRef;
  readonly beneficiary: BeneficiaryIdentityRef;
  readonly sourceFinancialAccountRef: string;
  readonly sourceCurrency: string;
  readonly sourceAmount: Money;
  readonly destinationCurrency: string;
  readonly minimumAcceptableDestinationMinor: bigint;
  readonly transactionPurpose: string;
  readonly deliveryPreference: 'STANDARD' | 'EXPEDITED';
  readonly maximumFeesMinor: bigint;
  readonly fxQuotationRef: string | null;
  readonly complianceEvidence: ComplianceEvidenceBundle;
  readonly authorizationRef: string | null;
  readonly expiresAt: UtcInstant;
};

export type FxQuotationLeg = {
  readonly legId: string;
  readonly sourceCurrency: string;
  readonly destinationCurrency: string;
  readonly sourceAmount: Money;
  readonly destinationAmount: Money;
  readonly rateNumerator: bigint;
  readonly rateDenominator: bigint;
  readonly providerId: string;
  readonly liquidityReservationRef: string | null;
  readonly feesMinor: bigint;
  readonly executionDeadline: UtcInstant;
  readonly settlementDependencyLegIds: readonly string[];
  readonly reconciliationRequirement: 'MATCH_PROVIDER_ACK' | 'MATCH_BANK_STATEMENT' | 'MATCH_CHAIN_FINALITY';
  readonly quoteExecutable: boolean;
};

export type MultiLegFxExecutionPlan = {
  readonly schemaVersion: typeof import('./constants.ts').INTERNATIONAL_FX_EXECUTION_PLAN_SCHEMA;
  readonly planId: string;
  readonly corridorId: string;
  readonly legs: readonly FxQuotationLeg[];
  readonly createdAt: UtcInstant;
};

export type DisclosedCostBreakdown = {
  readonly sourceFundingFeesMinor: bigint;
  readonly fxConversionSpreadMinor: bigint;
  readonly intermediaryFeesMinor: bigint;
  readonly externalSettlementCostsMinor: bigint;
  readonly destinationPayoutFeesMinor: bigint;
  readonly disclosedTaxesOrChargesMinor: bigint;
  readonly totalDisclosedFeesMinor: bigint;
  readonly currency: string;
};

export type DestinationAmountDisclosure = {
  readonly expectedDestinationAmount: Money;
  readonly guaranteedDestinationAmount: Money | null;
  readonly guaranteeClass: AmountGuaranteeClass;
};

export type InternationalRouteSplitAuthorization = {
  readonly customerAuthorized: boolean;
  readonly providerCapabilitiesOk: boolean;
  readonly withinApprovedLimits: boolean;
  readonly reconciliationPlanRef: string;
  readonly complianceControlsOk: boolean;
  readonly permitted: boolean;
  readonly reason: string;
};

export type InternationalPaymentOrchestrationRecord = {
  readonly orchestrationId: string;
  readonly idempotencyKey: string;
  readonly intent: InternationalPaymentIntent;
  readonly corridorId: string;
  readonly status: InternationalPaymentStatus;
  readonly routeRecommendation: RouteRecommendation | null;
  readonly fxPlan: MultiLegFxExecutionPlan | null;
  readonly costBreakdown: DisclosedCostBreakdown | null;
  readonly destinationDisclosure: DestinationAmountDisclosure | null;
  readonly escCapsuleCommitmentId: string | null;
  readonly ascCertificateRef: string | null;
  readonly externalNotificationFingerprints: readonly string[];
  readonly executionLocked: boolean;
  readonly beneficiaryLocked: boolean;
  readonly createdAt: UtcInstant;
  readonly updatedAt: UtcInstant;
};

export type CustomerInternationalPaymentTrackingView = {
  readonly schema: 'sunrey.consumer-bff.international-payment.v1';
  readonly paymentId: string;
  readonly sendingAmount: Money;
  readonly exchangeRateLabel: string | null;
  readonly totalDisclosedFeesMinor: bigint;
  readonly expectedRecipientAmount: Money;
  readonly guaranteedRecipientAmount: Money | null;
  readonly settlementEstimateUtc: UtcInstant | null;
  readonly status: InternationalPaymentStatus;
  readonly requiredCustomerAction: string | null;
  readonly receiptAvailable: boolean;
  readonly sandboxSimulation: true;
};

export type CorridorPerformanceAttribution = {
  readonly corridorId: string;
  readonly quotedTotalFeesMinor: bigint;
  readonly actualTotalFeesMinor: bigint | null;
  readonly quotedDeliveryMs: bigint;
  readonly actualDeliveryMs: bigint | null;
  readonly providerSettlementReliabilityBps: number;
  readonly observationCount: number;
};