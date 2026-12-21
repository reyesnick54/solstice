import {
  ballotCommitmentDigest,
  civicCommitmentDigest,
  civicRecordDigest,
  evidenceBatchLeafDigest,
  settlementRootHeaderDigest,
  sourceVersionHeadDigest,
  verificationEpochRootHeaderDigest,
} from './hash.ts';

export type CivicEvidenceRecordV1 = {
  readonly schemaVersion: 'cip.evidence.v1';
  readonly evidenceId: string;
  readonly sourceId: string;
  readonly snapshotDigest: string;
  readonly recordedAtUtc: string;
};

export type CivicClaimRecordV1 = {
  readonly schemaVersion: 'cip.claim.v1';
  readonly claimId: string;
  readonly sourceId: string;
  readonly subjectKind: 'PUBLIC_AUTHORITY' | 'INSTITUTION' | 'JURISDICTION';
  readonly subjectId: string;
  readonly claimDigest: string;
  readonly lensVersion: string;
};

export type CivicGateDecisionRecordV1 = {
  readonly schemaVersion: 'cip.gate_decision.v1';
  readonly claimId: string;
  readonly decisionId: string;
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
};

export type CivicStatusTransitionRecordV1 = {
  readonly schemaVersion: 'cip.status_transition.v1';
  readonly claimId: string;
  readonly fromStatus: string;
  readonly toStatus: string;
  readonly gateDecisionDigest: string;
  readonly transitionedAtUtc: string;
};

export type CivicRebuttalAnchorRecordV1 = {
  readonly schemaVersion: 'cip.rebuttal_anchor.v1';
  readonly rebuttalId: string;
  readonly claimId: string;
  readonly subjectKind: 'PUBLIC_AUTHORITY' | 'INSTITUTION' | 'JURISDICTION';
  readonly subjectId: string;
  readonly bodyDigest: string;
  readonly filedAtUtc: string;
};

export type CivicCommitmentRecordV1 = {
  readonly schemaVersion: 'cip.commitment.v1';
  readonly commitmentId: string;
  readonly commitmentRef: string;
  readonly subjectNodeId: string;
  readonly instrumentNodeId: string;
  readonly predicateId: string;
  readonly predicateSchemaVersion: string;
  readonly unitId: string;
  readonly unitDimension: string;
  readonly targetValueMinor: string;
  readonly deadlineUtc: string;
  readonly scope: string;
  readonly byteSpans: readonly {
    readonly snapshotId: string;
    readonly offset: string;
    readonly length: string;
    readonly contentSha256: string;
  }[];
  readonly registeredAtUtc: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
};

export type CivicEmissionRecordV1 = {
  readonly schemaVersion: 'cip.emission_record.v1';
  readonly emissionId: string;
  readonly epochId: string;
  readonly workUnitsMinor: string;
  readonly capMinor: string;
  readonly phiPpm: string;
  readonly emissionMinor: string;
  readonly inputDigests: readonly string[];
};

export function digestCivicCommitment(record: CivicCommitmentRecordV1): string {
  return civicCommitmentDigest({
    commitmentRef: record.commitmentRef,
    subjectNodeId: record.subjectNodeId,
    instrumentNodeId: record.instrumentNodeId,
    predicateId: record.predicateId,
    predicateSchemaVersion: record.predicateSchemaVersion,
    unitId: record.unitId,
    unitDimension: record.unitDimension,
    targetValueMinor: BigInt(record.targetValueMinor),
    deadlineUtc: record.deadlineUtc,
    scope: record.scope,
    byteSpans: record.byteSpans.map((span) =>
      Object.freeze({
        snapshotId: span.snapshotId,
        offset: BigInt(span.offset),
        length: BigInt(span.length),
        contentSha256: span.contentSha256,
      }),
    ),
  });
}

export function digestCivicEvidence(record: CivicEvidenceRecordV1): string {
  return civicRecordDigest('sunrey/civic/evidence/v1', record);
}

export function digestCivicClaim(record: CivicClaimRecordV1): string {
  return civicRecordDigest('sunrey/civic/claim/v1', record);
}

export function digestGateDecision(record: CivicGateDecisionRecordV1): string {
  return civicRecordDigest('sunrey/civic/gate_decision/v1', record);
}

export function digestStatusTransition(record: CivicStatusTransitionRecordV1): string {
  return civicRecordDigest('sunrey/civic/status_transition/v1', record);
}

export function digestRebuttalAnchor(record: CivicRebuttalAnchorRecordV1): string {
  return civicRecordDigest('sunrey/civic/rebuttal_anchor/v1', record);
}

export function digestEmissionRecord(record: CivicEmissionRecordV1): string {
  return civicRecordDigest('sunrey/civic/emission_record/v1', record);
}

export {
  ballotCommitmentDigest,
  civicCommitmentDigest,
  evidenceBatchLeafDigest,
  settlementRootHeaderDigest,
  sourceVersionHeadDigest,
  verificationEpochRootHeaderDigest,
};