import type { ClaimStatus } from '../status/status.ts';

export const CIP_EVIDENCE_WEIGHT_DECISION_SCHEMA = 'cip.board.evidence_weights.v1' as const;

export type CivicEvidenceStrength =
  | 'CORROBORATED'
  | 'SOURCE_ATTESTED'
  | 'PROPOSED_ATTESTED'
  | 'NONE';

export type EvidenceWeightTable = Readonly<{
  readonly decisionRef: string;
  readonly corroboratedQ32: bigint;
  readonly sourceAttestedQ32: bigint;
  readonly proposedAttestedQ32: bigint;
  readonly noneQ32: bigint;
}>;

export const P82_BAYES_EVIDENCE_WEIGHTS_REF = 'cip.board.weights.bayes.p82.v1' as const;
export const P82_STRICT_EVIDENCE_WEIGHTS_REF = 'cip.board.weights.strict.p82.v1' as const;

const ONE_Q32 = 1n << 32n;

export const P82_BAYES_EVIDENCE_WEIGHTS: EvidenceWeightTable = Object.freeze({
  decisionRef: P82_BAYES_EVIDENCE_WEIGHTS_REF,
  corroboratedQ32: ONE_Q32,
  sourceAttestedQ32: (ONE_Q32 * 7n) / 10n,
  proposedAttestedQ32: (ONE_Q32 * 3n) / 10n,
  noneQ32: 0n,
});

export const P82_STRICT_EVIDENCE_WEIGHTS: EvidenceWeightTable = Object.freeze({
  decisionRef: P82_STRICT_EVIDENCE_WEIGHTS_REF,
  corroboratedQ32: ONE_Q32,
  sourceAttestedQ32: 0n,
  proposedAttestedQ32: 0n,
  noneQ32: 0n,
});

export function evidenceStrengthFromClaimStatus(status: ClaimStatus): CivicEvidenceStrength {
  if (status === 'CORROBORATED') {
    return 'CORROBORATED';
  }
  if (status === 'UNDER_VERIFICATION' || status === 'OPEN' || status === 'DISPUTED' || status === 'CHALLENGED') {
    return 'SOURCE_ATTESTED';
  }
  if (status === 'PROPOSED' || status === 'NEEDS_EVIDENCE' || status === 'ABSTAINED') {
    return 'PROPOSED_ATTESTED';
  }
  return 'NONE';
}

export function weightForStrength(table: EvidenceWeightTable, strength: CivicEvidenceStrength): bigint {
  switch (strength) {
    case 'CORROBORATED':
      return table.corroboratedQ32;
    case 'SOURCE_ATTESTED':
      return table.sourceAttestedQ32;
    case 'PROPOSED_ATTESTED':
      return table.proposedAttestedQ32;
    default:
      return table.noneQ32;
  }
}
