import type { UtcInstant } from '@solstice/domain';

export const CIP_BOARD_DECISION_SCHEMA = 'cip.board_decision.v1' as const;

/** Lens publication remains inactive until a future governed enablement (Wave 8 P8.1). */
export const PUBLICATION_ENABLED = false as const;

export const CIP_BOARD_DECISION_KINDS = [
  'APPROVE_DOMAIN_TAXONOMY',
  'ASSIGN_COMMITMENT_DOMAIN',
  'APPROVE_EVIDENCE_WEIGHTS',
  'SET_PUBLICATION_THRESHOLDS',
  'APPROVE_LENS_VERSION',
  'RETIRE_LENS_VERSION',
  'SET_DEFAULT_LENS',
] as const;

export type CipBoardDecisionKind = (typeof CIP_BOARD_DECISION_KINDS)[number];

export type CipPolicyDomain = Readonly<{
  readonly domainId: string;
  readonly label: string;
}>;

export const EVIDENCE_WEIGHT_STATES = ['CORROBORATED', 'SOURCE_ATTESTED', 'SCHEMA_VALID', 'HELD'] as const;
export type EvidenceWeightState = (typeof EVIDENCE_WEIGHT_STATES)[number];

export type ApproveDomainTaxonomyPayload = Readonly<{
  readonly kind: 'APPROVE_DOMAIN_TAXONOMY';
  readonly domains: readonly CipPolicyDomain[];
}>;

export type AssignCommitmentDomainPayload = Readonly<{
  readonly kind: 'ASSIGN_COMMITMENT_DOMAIN';
  readonly assignments: readonly Readonly<{
    readonly commitmentNodeId: string;
    readonly domainId: string;
    readonly effectiveAt: UtcInstant;
  }>[];
}>;

export type ApproveEvidenceWeightsPayload = Readonly<{
  readonly kind: 'APPROVE_EVIDENCE_WEIGHTS';
  readonly weights: Readonly<Record<EvidenceWeightState, bigint>>;
}>;

export type SetPublicationThresholdsPayload = Readonly<{
  readonly kind: 'SET_PUBLICATION_THRESHOLDS';
  readonly wMin: bigint;
  readonly kappaMin: bigint;
}>;

export type ApproveLensVersionPayload = Readonly<{
  readonly kind: 'APPROVE_LENS_VERSION';
  readonly lensId: string;
  readonly lensVersion: string;
  readonly parameterDigest: string;
}>;

export type RetireLensVersionPayload = Readonly<{
  readonly kind: 'RETIRE_LENS_VERSION';
  readonly lensId: string;
  readonly lensVersion: string;
}>;

export type SetDefaultLensPayload = Readonly<{
  readonly kind: 'SET_DEFAULT_LENS';
  readonly lensId: string;
  readonly lensVersion: string;
}>;

export type CipBoardDecisionPayload =
  | ApproveDomainTaxonomyPayload
  | AssignCommitmentDomainPayload
  | ApproveEvidenceWeightsPayload
  | SetPublicationThresholdsPayload
  | ApproveLensVersionPayload
  | RetireLensVersionPayload
  | SetDefaultLensPayload;

export type CipBoardDecisionV1 = Readonly<{
  readonly schemaVersion: typeof CIP_BOARD_DECISION_SCHEMA;
  readonly decisionId: string;
  readonly kind: CipBoardDecisionKind;
  readonly effectiveAt: UtcInstant;
  readonly recordedAt: UtcInstant;
  readonly payload: CipBoardDecisionPayload;
  readonly approvers: readonly string[];
  readonly dissents: readonly string[];
  readonly recusals: readonly string[];
  readonly decisionDigest: string;
}>;