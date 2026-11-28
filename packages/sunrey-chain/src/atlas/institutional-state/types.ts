import type {
  AtlasCommitmentAlgorithmId,
  AtlasEvidenceAssuranceClassification,
  AtlasVerificationPurpose,
  INSTITUTIONAL_MERKLE_PROOF_FORMAT_VERSION,
  INSTITUTIONAL_STATE_COMMITMENT_SCHEMA_VERSION,
} from './constants.ts';

export type { AtlasEvidenceAssuranceClassification } from './constants.ts';

export type InstitutionalVerificationStatus =
  | 'PENDING'
  | 'COMMITMENT_VALID'
  | 'ATTESTATION_VALID'
  | 'FULLY_VERIFIED'
  | 'REJECTED';

export type InstitutionalStateCommitment = {
  readonly schemaVersion: typeof INSTITUTIONAL_STATE_COMMITMENT_SCHEMA_VERSION;
  readonly institutionId: string;
  readonly accountScopeCommitment: string;
  readonly stateEpoch: bigint;
  readonly snapshotId: string;
  readonly accountStateRoot: string;
  readonly sourceEvidenceRoot: string;
  readonly policyCommitment: string;
  readonly snapshotTimestamp: string;
  readonly previousCommitmentRef: string | null;
  readonly commitmentAlgorithmId: AtlasCommitmentAlgorithmId;
  readonly institutionAttestationRef: string | null;
  readonly verificationStatus: InstitutionalVerificationStatus;
  readonly commitmentHash: string;
};

export type InstitutionalStateCommitmentInput = Omit<
  InstitutionalStateCommitment,
  'schemaVersion' | 'commitmentHash'
>;

export type InstitutionalAccountStateInput = {
  /** Raw identifier — never emitted in exported proofs. */
  readonly accountScopeRef: string;
  readonly currencyCode: string;
  /** Minor units — never emitted in exported proofs. */
  readonly totalMinor: bigint;
  readonly classBreakdownMinor: Readonly<Record<string, bigint>>;
};

export type CommittedInstitutionalAccountState = {
  readonly ordinal: number;
  readonly accountStateCommitment: string;
};

export type InstitutionalMerkleMembershipProof = {
  readonly proofFormatVersion: typeof INSTITUTIONAL_MERKLE_PROOF_FORMAT_VERSION;
  readonly leafOrdinal: number;
  readonly leafIndex: number;
  readonly leafValueHex: string;
  readonly siblings: readonly string[];
  readonly leafCount: number;
};

export type InstitutionAttestationCredential = {
  readonly credentialId: string;
  readonly institutionId: string;
  readonly publicKeyFingerprint: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
};

export type InstitutionAttestation = {
  readonly attestationId: string;
  readonly institutionId: string;
  readonly snapshotId: string;
  readonly commitmentHash: string;
  readonly credentialId: string;
  readonly signedAt: string;
  readonly signatureHex: string;
  readonly algorithmId: AtlasCommitmentAlgorithmId;
};

export type InstitutionalEvidenceSource = {
  readonly sourceId: string;
  readonly sequenceNumber: bigint;
  readonly evidenceCommitmentHash: string;
  readonly observedAt: string;
  readonly signatureHex: string;
  readonly credentialId: string;
};

export type EvidenceVerificationContext = {
  readonly institutionId: string;
  readonly accountScopeCommitment: string;
  readonly policyCommitment: string;
  readonly credentials: readonly InstitutionAttestationCredential[];
  readonly sources: readonly InstitutionalEvidenceSource[];
  readonly commitment: InstitutionalStateCommitment;
  readonly attestation: InstitutionAttestation | null;
  readonly reconciliationComplete: boolean;
  readonly independentlyCorroborated: boolean;
  readonly nowUtc: string;
};

export type EvidenceVerificationResult = {
  readonly classification: AtlasEvidenceAssuranceClassification;
  readonly reasons: readonly string[];
  readonly commitmentIntact: boolean;
  readonly economicTruthProven: false;
};

export type EpochConsistencyResult = {
  readonly consistent: boolean;
  readonly reasons: readonly string[];
  readonly disclaimer: string;
};

export type PrivacyAwareProofBundle = {
  readonly purpose: AtlasVerificationPurpose;
  readonly commitment: {
    readonly commitmentHash: string;
    readonly institutionId: string;
    readonly stateEpoch: string;
  };
  readonly disclosedFields: Readonly<Record<string, string | null>>;
  readonly membershipProof: InstitutionalMerkleMembershipProof | null;
  readonly assurance: EvidenceVerificationResult;
};

export type AnchorBatchInput = {
  readonly commitments: readonly InstitutionalStateCommitment[];
  readonly sealedAt: string;
};

export type AnchorBatchRecord = {
  readonly batchId: string;
  readonly anchorRoot: string;
  readonly commitmentHashes: readonly string[];
  readonly evidenceBundleRoot: string;
  readonly sealedAt: string;
  readonly chainAvailable: boolean;
};

export type AtlasAnchoringConfig = {
  readonly batchIntervalMs: number;
  readonly maxBatchSize: number;
  readonly anchorWhenChainUnavailable: boolean;
};

export type CryptoAgilityDescriptor = {
  readonly activeAlgorithmId: AtlasCommitmentAlgorithmId;
  readonly migrationTargetAlgorithmId: AtlasCommitmentAlgorithmId | null;
  readonly independentlyAssessedPostQuantum: false;
  readonly notice: string;
};