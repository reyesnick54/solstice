/**
 * Evidence Vault payload kinds for CIP (Wave 0 contracts only).
 */

export type GateDecisionEvidenceV1 = {
  readonly schemaVersion: 'cip.gate_decision_evidence.v1';
  readonly claimId: string;
  readonly inputsDigest: string;
  readonly bridgingModelDigest: string;
  readonly parameterVersion: string;
  readonly criteria: {
    readonly c1: boolean;
    readonly c2: boolean;
    readonly c3: boolean;
    readonly c4: boolean;
    readonly c5: boolean;
    readonly c6: boolean;
  };
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type EmissionEvidenceV1 = {
  readonly schemaVersion: 'cip.emission_evidence.v1';
  readonly emissionId: string;
  readonly epochId: string;
  /** W_e — work units in minor units (integer string). */
  readonly workUnitsMinor: string;
  /** Cap_e */
  readonly capMinor: string;
  /** phi in parts-per-million (integer string). */
  readonly phiPpm: string;
  /** E_e */
  readonly emissionMinor: string;
  readonly inputDigests: readonly string[];
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type DistributionReversalEvidenceV1 = {
  readonly schemaVersion: 'cip.distribution_reversal_evidence.v1';
  readonly reversalId: string;
  readonly epochId: string;
  readonly reasonCode: string;
  readonly inputDigests: readonly string[];
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type CommitmentRegistrationEvidenceV1 = {
  readonly schemaVersion: 'cip.commitment_registration_evidence.v1';
  readonly commitmentId: string;
  readonly commitmentDigest: string;
  readonly curatorId: string;
  readonly reviewerId: string;
  readonly predicateCatalogVersion: string;
  readonly inputDigests: readonly string[];
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export const CIP_EVIDENCE_VAULT_KINDS = [
  'CIP_GATE_DECISION_EVIDENCE',
  'CIP_EMISSION_EVIDENCE',
  'CIP_DISTRIBUTION_REVERSAL_EVIDENCE',
  'CIP_COMMITMENT_REGISTRATION_EVIDENCE',
  'CIP_CONDUCT_EVENT_EVIDENCE',
  'CIP_CONDUCT_LINK_EVIDENCE',
  'CIP_REVIEW_TASK_EVIDENCE',
  'CIP_REVIEW_ACTION_EVIDENCE',
  'CIP_REVIEW_WORK_ITEM_EVIDENCE',
] as const;

export type CipEvidenceVaultKind = (typeof CIP_EVIDENCE_VAULT_KINDS)[number];