export const ATLAS_INSTITUTIONAL_STATE_CAPABILITY_ID = 'sunrey-atlas-institutional-state' as const;

export const INSTITUTIONAL_STATE_COMMITMENT_SCHEMA_VERSION = 'atlas.institutional-state-commitment.v1' as const;
export const INSTITUTIONAL_MERKLE_PROOF_FORMAT_VERSION = 'atlas.merkle-membership.v1' as const;

export const ATLAS_ACCOUNT_SCOPE_DOMAIN = 'sunrey.atlas.account-scope.v1' as const;
export const ATLAS_ACCOUNT_STATE_DOMAIN = 'sunrey.atlas.account-state.v1' as const;
export const ATLAS_POLICY_DOMAIN = 'sunrey.atlas.policy.v1' as const;
export const ATLAS_COMMITMENT_DOMAIN = 'sunrey.atlas.institutional-state-commitment.v1' as const;
export const ATLAS_ATTESTATION_DOMAIN = 'sunrey.atlas.institution-attestation.v1' as const;

export const ATLAS_MERKLE_LEAF_DOMAIN = 'sunrey.atlas.merkle.leaf.v1' as const;
export const ATLAS_MERKLE_NODE_DOMAIN = 'sunrey.atlas.merkle.node.v1' as const;

export const ATLAS_SUPPORTED_COMMITMENT_ALGORITHMS = Object.freeze([
  'SHA256_COMMIT_V1',
  'SHA256_COMMIT_V1_PQ_READY',
] as const);

export type AtlasCommitmentAlgorithmId = (typeof ATLAS_SUPPORTED_COMMITMENT_ALGORITHMS)[number];

export const ATLAS_EVIDENCE_ASSURANCE_CLASSIFICATIONS = Object.freeze([
  'UNVERIFIED',
  'SOURCE_AUTHENTICATED',
  'COMMITMENT_VERIFIED',
  'RECONCILED',
  'INDEPENDENTLY_CORROBORATED',
  'DISPUTED',
  'REVOKED',
  'EXPIRED',
] as const);

export type AtlasEvidenceAssuranceClassification = (typeof ATLAS_EVIDENCE_ASSURANCE_CLASSIFICATIONS)[number];

export const ATLAS_VERIFICATION_PURPOSES = Object.freeze([
  'AUDITOR_INTEGRITY',
  'INSTITUTION_RECONCILIATION',
  'REGULATOR_SCOPE_CHECK',
  'LINEAGE_TRACE',
] as const);

export type AtlasVerificationPurpose = (typeof ATLAS_VERIFICATION_PURPOSES)[number];

export const ATLAS_DISCLOSURE_FIELDS = Object.freeze({
  AUDITOR_INTEGRITY: Object.freeze(['commitmentHash', 'accountStateRoot', 'sourceEvidenceRoot', 'epoch']),
  INSTITUTION_RECONCILIATION: Object.freeze([
    'commitmentHash',
    'accountStateRoot',
    'sourceEvidenceRoot',
    'policyCommitment',
    'verificationStatus',
  ]),
  REGULATOR_SCOPE_CHECK: Object.freeze(['commitmentHash', 'accountScopeCommitment', 'policyCommitment']),
  LINEAGE_TRACE: Object.freeze(['commitmentHash', 'previousCommitmentRef', 'snapshotTimestamp']),
} as const satisfies Record<AtlasVerificationPurpose, readonly string[]>);

/** Simulation-only default; production remains inactive. */
export const ATLAS_DEFAULT_ANCHORING_CONFIG = Object.freeze({
  batchIntervalMs: 300_000,
  maxBatchSize: 32,
  anchorWhenChainUnavailable: false,
});

export const ATLAS_CRYPTOGRAPHIC_AGILITY_NOTICE =
  'Algorithm identifiers describe commitment hashing only. ATLAS does not represent fully post-quantum secure operation without independent assessment.' as const;

export const ATLAS_CHAIN_INTEGRITY_DISCLAIMER =
  'A hash chain of institutional state commitments does not prove that every underlying financial transaction was valid or authorized.' as const;