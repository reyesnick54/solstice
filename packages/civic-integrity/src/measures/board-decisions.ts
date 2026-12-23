import { civicRecordDigest } from '../codec/hash.ts';

export type BoardDecisionKind =
  | 'APPROVE_LENS_VERSION'
  | 'ASSIGN_COMMITMENT_DOMAIN'
  | 'EVIDENCE_WEIGHTS';

export type BoardDecisionBase<K extends BoardDecisionKind> = {
  readonly schemaVersion: 'cip.board_decision.v1';
  readonly decisionKind: K;
  readonly decisionId: string;
  readonly recordedAtUtc: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type ApproveLensVersionDecision = BoardDecisionBase<'APPROVE_LENS_VERSION'> & {
  readonly lensId: string;
  readonly lensVersion: string;
  readonly methodDigest: string;
};

export type AssignCommitmentDomainDecision = BoardDecisionBase<'ASSIGN_COMMITMENT_DOMAIN'> & {
  readonly commitmentNodeId: string;
  readonly policyDomainId: string;
  readonly subjectId: string;
};

export type EvidenceWeightsDecision = BoardDecisionBase<'EVIDENCE_WEIGHTS'> & {
  readonly weightsDecisionId: string;
  readonly label: string;
  /** observation claimId -> weight Q32 string */
  readonly weightsByClaimId: Readonly<Record<string, string>>;
};

export type BoardDecision =
  | ApproveLensVersionDecision
  | AssignCommitmentDomainDecision
  | EvidenceWeightsDecision;

export function digestBoardDecision(decision: BoardDecision): string {
  return civicRecordDigest('sunrey/civic/board_decision/v1', decision as Record<string, unknown>);
}