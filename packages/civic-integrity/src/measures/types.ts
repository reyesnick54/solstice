import type { UtcInstant } from '@solstice/domain';

import type { Claim, ClaimStatusRecord } from '../status/status.ts';
import type { GateDecisionWitness } from './gate-witness.ts';

export type PolicyDomainId = string;

export type MeasureFigureKind = 'MEASURED' | 'INSUFFICIENT_EVIDENCE';

export type GapIntervalQ32 = {
  readonly p05Q32: bigint;
  readonly p50Q32: bigint;
  readonly p95Q32: bigint;
};

export type DomainMeasureFigure = {
  readonly kind: MeasureFigureKind;
  readonly policyDomainId: PolicyDomainId;
  readonly subjectId: string;
  readonly coverageQ32: bigint;
  readonly interval: GapIntervalQ32 | null;
  readonly lensVersion: string;
  readonly methodDigest: string;
  readonly graphSnapshotDigest: string;
  readonly seed: string;
  readonly boardDecisionDigests: readonly string[];
  readonly stability: 'STABLE' | 'UNSTABLE';
};

export type MeasureResult = {
  readonly asOf: UtcInstant;
  readonly lensId: string;
  readonly lensVersion: string;
  readonly figures: readonly DomainMeasureFigure[];
  readonly resultDigest: string;
};

export type SourceAdmissionRecord = {
  readonly sourceId: string;
  readonly admissionDigest: string;
};

export type SnapshotRecord = {
  readonly snapshotId: string;
  readonly snapshotDigest: string;
};

export type ByteSpanExcerpt = {
  readonly snapshotId: string;
  readonly offset: bigint;
  readonly length: bigint;
  readonly excerptDigest: string;
};

export type MeasureObservation = {
  readonly claim: Claim;
  readonly commitmentNodeId: string;
  readonly observedValueMinor: bigint;
  readonly sourceId: string;
  readonly snapshotId: string;
  readonly byteSpanExcerpts: readonly ByteSpanExcerpt[];
  readonly observerCorroborationDigest: string | null;
  readonly statusAsOf: Claim['status'];
  readonly statusTransition: ClaimStatusRecord;
  readonly gateDecisionWitness: GateDecisionWitness | null;
};

export type CommitmentDomainBinding = {
  readonly commitmentNodeId: string;
  readonly policyDomainId: PolicyDomainId;
  readonly subjectId: string;
  readonly domainDecisionDigest: string;
};