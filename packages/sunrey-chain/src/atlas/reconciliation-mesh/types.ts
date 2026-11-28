import type { UtcInstant } from '../../../../domain/src/time.ts';

import type {
  DiscrepancyResolutionStatus,
  DiscrepancySeverity,
  InstitutionalSuspensionScope,
  MatchConfidenceLevel,
  ReconciliationClassification,
  ReconciliationRunMode,
  ReconciliationSourceSystem,
} from './taxonomy.ts';

export type InstitutionalReconciliationProfile = {
  readonly profileId: string;
  readonly institutionId: string;
  readonly accountRefs: readonly string[];
  readonly currencies: readonly string[];
  readonly expectedSourceSystems: readonly ReconciliationSourceSystem[];
  readonly settlementLagMs: number;
  readonly matchingCriteria: readonly ReconciliationMatchCriterion[];
  readonly amountToleranceMinor: bigint | null;
  readonly nativeAssetExactMatch: true;
  readonly requiredFrequencyMs: number;
  readonly escalationPolicyId: string;
  readonly materialityThresholdMinor: bigint;
  readonly institutionalPolicyRef: string;
};

export type ReconciliationMatchCriterion =
  | 'EXACT_TRANSACTION_ID'
  | 'AUTHENTICATED_PROVIDER_REFERENCE'
  | 'SETTLEMENT_INSTRUCTION_REFERENCE'
  | 'CORRELATION_IDENTIFIER'
  | 'AMOUNT_AND_CURRENCY'
  | 'TIMING_WINDOW'
  | 'COUNTERPARTY_EVIDENCE';

export type FinancialReconciliationRecord = {
  readonly recordId: string;
  readonly institutionId: string;
  readonly sourceSystem: ReconciliationSourceSystem;
  readonly accountRef: string | null;
  readonly currency: string;
  readonly amountMinor: bigint;
  readonly nativeAtomicQuantity: bigint | null;
  readonly transactionId: string | null;
  readonly providerReference: string | null;
  readonly settlementInstructionRef: string | null;
  readonly correlationId: string | null;
  readonly counterpartyEvidenceRef: string | null;
  readonly observedAt: UtcInstant;
  readonly finalityState: 'PROVISIONAL' | 'FINAL' | 'UNKNOWN' | null;
  readonly duplicateOfRecordId: string | null;
};

export type ReconciliationMatchResult = {
  readonly matchId: string;
  readonly classification: ReconciliationClassification;
  readonly confidence: MatchConfidenceLevel;
  readonly leftRecordId: string | null;
  readonly rightRecordId: string | null;
  readonly exposureMinor: bigint;
  readonly currency: string;
  readonly notes: readonly string[];
  readonly permitsFinancialCorrection: false;
};

export type ReconciliationCheckpoint = {
  readonly institutionId: string;
  readonly sourceSystem: ReconciliationSourceSystem;
  readonly watermarkRecordId: string;
  readonly watermarkObservedAt: UtcInstant;
  readonly runId: string;
  readonly updatedAt: UtcInstant;
};

export type FinancialDiscrepancy = {
  readonly discrepancyId: string;
  readonly institutionId: string;
  readonly sourceSystems: readonly ReconciliationSourceSystem[];
  readonly financialExposureMinor: bigint;
  readonly currency: string;
  readonly transactionReferences: readonly string[];
  readonly evidenceRefs: readonly string[];
  readonly discoveredAt: UtcInstant;
  readonly severity: DiscrepancySeverity;
  readonly assignedOwner: string | null;
  readonly resolutionStatus: DiscrepancyResolutionStatus;
  readonly classification: ReconciliationClassification;
  readonly resolutionHistory: readonly DiscrepancyResolutionEvent[];
};

export type DiscrepancyResolutionEvent = {
  readonly at: UtcInstant;
  readonly actorId: string;
  readonly status: DiscrepancyResolutionStatus;
  readonly note: string;
  readonly evidenceRef: string | null;
};

export type ReconciliationRunReport = {
  readonly runId: string;
  readonly institutionId: string;
  readonly mode: ReconciliationRunMode;
  readonly profileId: string;
  readonly startedAt: UtcInstant;
  readonly completedAt: UtcInstant;
  readonly matches: readonly ReconciliationMatchResult[];
  readonly unmatchedExposureMinor: bigint;
  readonly openDiscrepancyCount: number;
  readonly metricsDigest: string;
  readonly settlementCertificateDigest: string | null;
};

export type InstitutionalSettlementSuspension = {
  readonly suspensionId: string;
  readonly institutionId: string;
  readonly scope: InstitutionalSuspensionScope;
  readonly scopeRef: string;
  readonly reason: string;
  readonly discrepancyId: string;
  readonly suspendedAt: UtcInstant;
  readonly liftsUnrelatedServices: false;
};

export type HeliosReconciliationInsight = {
  readonly insightId: string;
  readonly institutionId: string;
  readonly patternSummary: string;
  readonly suspectedCause: string;
  readonly recommendedResolution: string;
  readonly mayApproveAccountingCorrection: false;
  readonly relatedDiscrepancyIds: readonly string[];
};

export type CompensatingCorrectionRequest = {
  readonly correctionId: string;
  readonly discrepancyId: string;
  readonly institutionId: string;
  readonly currency: string;
  readonly amountMinor: bigint;
  readonly narrative: string;
  readonly executionAuthorityRef: string;
};

export type CompensatingCorrectionResult = {
  readonly correctionId: string;
  readonly journalRef: string;
  readonly postedAt: UtcInstant;
  readonly doubleEntryPreserved: true;
};