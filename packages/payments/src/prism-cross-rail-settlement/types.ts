import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { SettlementInstrument } from '../prism-universal-rail/types.ts';
import type {
  AcknowledgementSemantics,
  CrossRailExceptionKind,
  CrossRailLegKind,
  CrossRailLegState,
  FundingAvailabilitySemantics,
  FundingReleasePolicy,
  ObservedFinalityClassification,
  ReconciliationStatus,
  ReversalExposureClassification,
  SuspensionScope,
} from './taxonomy.ts';
import type {
  FUNDING_FINALITY_EVIDENCE_SCHEMA,
  RAIL_FINALITY_PROFILE_SCHEMA,
} from './constants.ts';

export type RailFinalityProfile = {
  readonly schemaVersion: typeof RAIL_FINALITY_PROFILE_SCHEMA;
  readonly profileVersion: string;
  readonly railId: string;
  readonly providerId: string;
  readonly settlementInstrument: SettlementInstrument;
  readonly acknowledgementSemantics: AcknowledgementSemantics;
  readonly fundingAvailabilitySemantics: FundingAvailabilitySemantics;
  readonly requiredExternalConfirmations: readonly string[];
  readonly legalFinalityReference: string | null;
  readonly contractualFinalityReference: string | null;
  readonly cancellationWindowSeconds: number | null;
  readonly reversalEligible: boolean;
  readonly chargebackExposure: boolean;
  readonly returnOrDisputeConditions: readonly string[];
  readonly reconciliationRequired: boolean;
  readonly maxPermittedUnresolvedExposureMinor: bigint;
};

export type FundingFinalityEvidence = {
  readonly schemaVersion: typeof FUNDING_FINALITY_EVIDENCE_SCHEMA;
  readonly evidenceId: string;
  readonly fundingTransactionId: string;
  readonly railProfileId: string;
  readonly sourceEvidenceRefs: readonly string[];
  readonly providerTransactionRef: string | null;
  readonly externalBlockchainRef: string | null;
  readonly confirmedAmountMinor: bigint;
  readonly currency: CurrencyCode;
  readonly observedFinalityClassification: ObservedFinalityClassification;
  readonly verificationTimestamp: UtcInstant;
  readonly reversalExposureClassification: ReversalExposureClassification;
  readonly evidenceFreshnessSeconds: number;
  readonly reconciliationStatus: ReconciliationStatus;
  readonly releasePolicy: FundingReleasePolicy;
  readonly providerGuaranteeEvidenceRef: string | null;
};

export type FundingEligibilityDecision = {
  readonly action: string;
  readonly permitted: boolean;
  readonly minimumFinalityRequired: ObservedFinalityClassification;
  readonly observedFinality: ObservedFinalityClassification;
  readonly releasePolicy: FundingReleasePolicy;
  readonly reasons: readonly string[];
};

export type CrossRailSettlementLeg = {
  readonly legId: string;
  readonly kind: CrossRailLegKind;
  readonly state: CrossRailLegState;
  readonly prerequisiteLegIds: readonly string[];
  readonly irreversible: boolean;
  readonly fundingEvidenceId: string | null;
  readonly ascLegCommitment: string | null;
  readonly amountMinor: bigint;
  readonly currency: CurrencyCode;
};

export type CrossRailSettlementGraph = {
  readonly orchestrationId: string;
  readonly legs: readonly CrossRailSettlementLeg[];
  readonly capsuleCommitmentId: string;
};

export type ExposureLimitDimension = {
  readonly providerId?: string;
  readonly railId?: string;
  readonly institutionId?: string;
  readonly currency?: CurrencyCode;
  readonly jurisdiction?: string;
  readonly settlementRouteId?: string;
  readonly assetSymbol?: string;
};

export type ExposureLimitRule = ExposureLimitDimension & {
  readonly limitId: string;
  readonly maxUnresolvedExposureMinor: bigint;
};

export type UnresolvedExposureSnapshot = {
  readonly totalUnresolvedMinor: bigint;
  readonly byCurrency: Readonly<Record<string, string>>;
  readonly byProvider: Readonly<Record<string, string>>;
  readonly reversibleFundingMinor: bigint;
  readonly irreversibleDownstreamMinor: bigint;
  readonly netExposureMinor: bigint;
};

export type CrossRailExceptionRecord = {
  readonly exceptionId: string;
  readonly kind: CrossRailExceptionKind;
  readonly orchestrationId: string;
  readonly openedAt: UtcInstant;
  readonly exposureMinor: bigint;
  readonly currency: CurrencyCode;
  readonly suspended: boolean;
  readonly evidenceRefs: readonly string[];
};

export type SuspensionRecord = {
  readonly suspensionId: string;
  readonly scope: SuspensionScope;
  readonly scopeKey: string;
  readonly reason: string;
  readonly effectiveAt: UtcInstant;
  readonly liftedAt: UtcInstant | null;
};

export type OperationalExposureDashboard = {
  readonly asOf: UtcInstant;
  readonly fundsPendingFinalityMinor: Readonly<Record<string, string>>;
  readonly provisionalFiatCreditsMinor: Readonly<Record<string, string>>;
  readonly restrictedFundsMinor: Readonly<Record<string, string>>;
  readonly reversalExposureMinor: Readonly<Record<string, string>>;
  readonly unresolvedCrossRailCount: number;
  readonly nativeAssetsPendingDelivery: number;
  readonly providerRisk: Readonly<Record<string, { readonly exposureMinor: string; readonly openExceptions: number }>>;
  readonly reconciliationStatus: Readonly<Record<string, ReconciliationStatus>>;
};

export type CrossRailOrchestrationRecord = {
  readonly orchestrationId: string;
  readonly idempotencyKey: string;
  readonly graph: CrossRailSettlementGraph;
  readonly status: 'ACTIVE' | 'COMPLETED' | 'EXCEPTION' | 'SUSPENDED';
  readonly fundingEvidence: readonly FundingFinalityEvidence[];
  readonly exceptions: readonly CrossRailExceptionRecord[];
};