/**
 * Evidence Vault payload kinds for Wave 4 conduct recording (sealed by callers).
 */

export type CipConductEventEvidenceV1 = {
  readonly schemaVersion: 'cip.conduct_event_evidence.v1';
  readonly eventNodeId: string;
  readonly eventRef: string;
  readonly eventKind: string;
  readonly eventKindCatalogueVersion: string;
  readonly subjectNodeId: string;
  readonly snapshotDigest: string;
  readonly conductDigest: string;
  readonly curatorId: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type CipConductLinkEvidenceV1 = {
  readonly schemaVersion: 'cip.conduct_link_evidence.v1';
  readonly edgeId: string;
  readonly edgeKind: 'EVIDENCES' | 'CONCERNS';
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly linkDigest: string;
  readonly curatorId: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export const CIP_CONDUCT_EVIDENCE_VAULT_KINDS = [
  'CIP_CONDUCT_EVENT_EVIDENCE',
  'CIP_CONDUCT_LINK_EVIDENCE',
] as const;

export type CipConductEvidenceVaultKind = (typeof CIP_CONDUCT_EVIDENCE_VAULT_KINDS)[number];