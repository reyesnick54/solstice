import type { UtcInstant } from '../../../domain/src/time.ts';
import type {
  AccountStateVersionId,
  EvidenceRefId,
  InstitutionalObservationId,
  InstitutionId,
  LedgerTwinSnapshotId,
  PseudonymousAccountRef,
  TenantId,
} from './ids.ts';
import type {
  AccountStateClassification,
  AttestationStatus,
  AtlasReconciliationStatus,
  SequenceAnomalyKind,
  SequenceAssuranceLevel,
} from './taxonomy.ts';

export type InstitutionalAccountState = {
  readonly institutionId: InstitutionId;
  readonly tenantId: TenantId;
  readonly pseudonymousAccountRef: PseudonymousAccountRef;
  readonly currency: string;
  readonly reportedLedgerBalanceMinor: bigint;
  readonly reportedAvailableBalanceMinor: bigint;
  readonly reservedBalanceMinor: bigint | null;
  readonly restrictedBalanceMinor: bigint | null;
  readonly sourceEventSequence: bigint | null;
  readonly sourceTimestamp: UtcInstant;
  readonly observationTimestamp: UtcInstant;
  readonly sourceEvidenceRef: EvidenceRefId;
  readonly attestationStatus: AttestationStatus;
  readonly reconciliationStatus: AtlasReconciliationStatus;
  readonly policyVersion: string;
  readonly stateVersion: number;
  readonly classification: AccountStateClassification;
  readonly sequenceAssurance: SequenceAssuranceLevel;
  readonly observationId: InstitutionalObservationId;
  readonly stateVersionId: AccountStateVersionId;
};

/** Append-only institutional financial observation — never overwritten in the store. */
export type InstitutionalFinancialObservation = {
  readonly observationId: InstitutionalObservationId;
  readonly institutionId: InstitutionId;
  readonly tenantId: TenantId;
  readonly pseudonymousAccountRef: PseudonymousAccountRef;
  readonly currency: string;
  readonly reportedLedgerBalanceMinor: bigint;
  readonly reportedAvailableBalanceMinor: bigint;
  readonly reservedBalanceMinor: bigint | null;
  readonly restrictedBalanceMinor: bigint | null;
  readonly sourceEventSequence: bigint | null;
  readonly sourceTimestamp: UtcInstant;
  readonly ingestedAt: UtcInstant;
  readonly sourceEvidenceRef: EvidenceRefId;
  readonly attestationStatus: AttestationStatus;
  readonly idempotencyKey: string;
  readonly sequenceAssurance: SequenceAssuranceLevel;
};

export type SequenceAnomaly = {
  readonly kind: SequenceAnomalyKind;
  readonly observationId: InstitutionalObservationId;
  readonly details: string;
  readonly detectedAt: UtcInstant;
};

export type AccountSequenceCursor = {
  readonly institutionId: InstitutionId;
  readonly tenantId: TenantId;
  readonly pseudonymousAccountRef: PseudonymousAccountRef;
  readonly lastAcceptedSequence: bigint | null;
  readonly sequenceAssurance: SequenceAssuranceLevel;
  readonly lastObservationId: InstitutionalObservationId | null;
};

export type InstitutionalLedgerTwinSnapshot = {
  readonly snapshotId: LedgerTwinSnapshotId;
  readonly institutionId: InstitutionId;
  readonly tenantId: TenantId;
  readonly accountScope: readonly PseudonymousAccountRef[];
  readonly capturedAt: UtcInstant;
  readonly stateVersion: number;
  readonly policyVersion: string;
  readonly verificationStatus: AccountStateClassification;
  readonly accountStates: readonly InstitutionalAccountState[];
  readonly observationRefs: readonly InstitutionalObservationId[];
  readonly stateCommitment: string;
  readonly merkleRootPlaceholder: string | null;
};