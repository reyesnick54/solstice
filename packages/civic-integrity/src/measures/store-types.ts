import type { UtcInstant } from '@solstice/domain';

import type { CegGraphQueryMode } from '../graph/query.ts';

/** Same temporal modes as `queryCegNodes` — as-of queries use asKnown or asPublished only here. */
export type MeasureReadMode = Extract<CegGraphQueryMode, 'asKnown' | 'asPublished'>;

export const MEASURE_OUTCOME_KINDS = [
  'GAP_INTERVAL',
  'INSUFFICIENT_EVIDENCE',
  'NO_DUE_COMMITMENTS',
] as const;

export type MeasureOutcomeKind = (typeof MEASURE_OUTCOME_KINDS)[number];

/** Q32.32 fixed-point gap percentiles for anchored store records (scale 2^32, floor). */
export type StoredGapIntervalQ32 = Readonly<{
  readonly p5Q32: bigint;
  readonly p50Q32: bigint;
  readonly p95Q32: bigint;
}>;

export type MeasureBitemporal = Readonly<{
  readonly validTime: UtcInstant;
  readonly knowableAt: UtcInstant;
  readonly recordedAt: UtcInstant;
}>;

export type BoardDecisionRecord = MeasureBitemporal &
  Readonly<{
    readonly decisionId: string;
    readonly lensVersion: string;
    readonly methodDigest: string;
    readonly approvingMemberIds: readonly string[];
    readonly recusalMemberIds: readonly string[];
    readonly dissentNotes: readonly string[];
    readonly limitations: readonly string[];
    readonly legalReviewState: 'RESEARCH_REQUIRED';
  }>;

export type LensVersionRecord = MeasureBitemporal &
  Readonly<{
    readonly lensId: string;
    readonly lensVersion: string;
    readonly specDigest: string;
    readonly methodDigest: string;
    readonly approvingDecisionId: string;
    readonly status: 'ACTIVE' | 'RETIRED';
    readonly domainScope: readonly string[];
    readonly declaredCrossDomainAggregation: boolean;
    readonly aggregationLabel: string | null;
    readonly dissents: readonly string[];
    readonly limitations: readonly string[];
  }>;

export type MeasureResultRecord = MeasureBitemporal &
  Readonly<{
    readonly resultId: string;
    readonly resultDigest: string;
    readonly subjectNodeId: string;
    readonly policyDomainId: string;
    readonly lensId: string;
    readonly lensVersion: string;
    readonly asOfUtc: UtcInstant;
    readonly outcome: MeasureOutcomeKind;
    readonly gapInterval: StoredGapIntervalQ32 | null;
    readonly coverageKappaPpm: bigint;
    readonly evidencedCommitmentCount: number;
    readonly dueCommitmentCount: number;
    readonly boardDecisionId: string;
    readonly graphSnapshotDigest: string;
    readonly computationSeed: string;
    readonly bootstrapSeed: string;
    readonly traceDigest: string;
    readonly coverageThresholdPpm: bigint;
  }>;

export type LensComparisonRecord = MeasureBitemporal &
  Readonly<{
    readonly comparisonId: string;
    readonly subjectNodeId: string;
    readonly policyDomainId: string;
    readonly asOfUtc: UtcInstant;
    readonly lensIdA: string;
    readonly lensVersionA: string;
    readonly lensIdB: string;
    readonly lensVersionB: string;
    readonly disagreementQ32: bigint | null;
    readonly boardDecisionId: string;
  }>;

export type MeasureTraceRecord = MeasureBitemporal &
  Readonly<{
    readonly traceDigest: string;
    readonly resultDigest: string;
    readonly subjectNodeId: string;
    readonly policyDomainId: string;
    readonly lensId: string;
    readonly asOfUtc: UtcInstant;
    readonly commitmentNodeIds: readonly string[];
    readonly conductEventNodeIds: readonly string[];
    readonly gateDecisionIds: readonly string[];
    readonly evidenceBatchIds: readonly string[];
    readonly boardDecisionId: string;
    readonly explainabilityDigest: string;
  }>;

export type SubjectDirectoryEntry = Readonly<{
  readonly subjectNodeId: string;
}>;