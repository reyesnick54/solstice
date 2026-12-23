import { asUtcInstant } from '@solstice/domain';

import {
  digestAnchoredMeasureResultRecord,
  digestAnchoredMeasureTraceRecord,
  type AnchoredCivicMeasureRecord,
} from './records.ts';
import type {
  BoardDecisionRecord,
  LensComparisonRecord,
  LensVersionRecord,
  MeasureResultRecord,
  MeasureTraceRecord,
} from './store-types.ts';

const T_PUBLISH = asUtcInstant('2026-06-01T00:00:00.000Z');
const T_KNOW_LATE = asUtcInstant('2026-06-15T00:00:00.000Z');
const T_RECORD_EARLY = asUtcInstant('2026-06-02T00:00:00.000Z');
const T_RECORD_LATE = asUtcInstant('2026-06-16T00:00:00.000Z');
const T_ASOF = asUtcInstant('2026-05-31T00:00:00.000Z');
const T_ASOF_NEW = asUtcInstant('2026-06-20T00:00:00.000Z');

export const WAVE8_FIXTURE_SUBJECT = 'subject.alpina.finance';
export const WAVE8_FIXTURE_DOMAIN = 'policy.public_finance';
export const WAVE8_FIXTURE_LENS_A = 'cip.lens.commitment_gap.a';
export const WAVE8_FIXTURE_LENS_B = 'cip.lens.commitment_gap.b';

const BOARD: BoardDecisionRecord = Object.freeze({
  decisionId: 'board.decision.wave8.fixture',
  lensVersion: 'cip.lens.fixture.v1',
  methodDigest: 'method.digest.wave8',
  approvingMemberIds: Object.freeze(['member.a', 'member.b']),
  recusalMemberIds: Object.freeze(['member.c']),
  dissentNotes: Object.freeze(['member.c: scope too narrow']),
  limitations: Object.freeze(['synthetic fixture only']),
  legalReviewState: 'RESEARCH_REQUIRED',
  validTime: T_PUBLISH,
  knowableAt: T_PUBLISH,
  recordedAt: T_RECORD_EARLY,
});

const LENS_A: LensVersionRecord = Object.freeze({
  lensId: WAVE8_FIXTURE_LENS_A,
  lensVersion: 'wave8.v1',
  specDigest: 'spec.digest.a',
  methodDigest: 'method.digest.a',
  approvingDecisionId: BOARD.decisionId,
  status: 'ACTIVE',
  domainScope: Object.freeze([WAVE8_FIXTURE_DOMAIN]),
  declaredCrossDomainAggregation: false,
  aggregationLabel: null,
  dissents: Object.freeze([]),
  limitations: Object.freeze(['fixture']),
  validTime: T_PUBLISH,
  knowableAt: T_PUBLISH,
  recordedAt: T_RECORD_EARLY,
});

const LENS_B: LensVersionRecord = Object.freeze({
  lensId: WAVE8_FIXTURE_LENS_B,
  lensVersion: 'wave8.v1',
  specDigest: 'spec.digest.b',
  methodDigest: 'method.digest.b',
  approvingDecisionId: BOARD.decisionId,
  status: 'ACTIVE',
  domainScope: Object.freeze([WAVE8_FIXTURE_DOMAIN]),
  declaredCrossDomainAggregation: false,
  aggregationLabel: null,
  dissents: Object.freeze([]),
  limitations: Object.freeze(['fixture']),
  validTime: T_PUBLISH,
  knowableAt: T_PUBLISH,
  recordedAt: T_RECORD_EARLY,
});

const Q32_SCALE = 1n << 32n;

function gapResult(overrides: Partial<MeasureResultRecord> & Pick<MeasureResultRecord, 'resultId'>): MeasureResultRecord {
  const gapInterval = Object.freeze({
    p5Q32: 1n * Q32_SCALE / 10n,
    p50Q32: 2n * Q32_SCALE / 10n,
    p95Q32: 4n * Q32_SCALE / 10n,
  });
  const base = Object.freeze({
    subjectNodeId: WAVE8_FIXTURE_SUBJECT,
    policyDomainId: WAVE8_FIXTURE_DOMAIN,
    lensId: WAVE8_FIXTURE_LENS_A,
    lensVersion: 'wave8.v1',
    asOfUtc: T_ASOF,
    outcome: 'GAP_INTERVAL' as const,
    gapInterval,
    coverageKappaPpm: 900_000n,
    evidencedCommitmentCount: 9,
    dueCommitmentCount: 10,
    boardDecisionId: BOARD.decisionId,
    graphSnapshotDigest: 'graph.snapshot.digest.fixture',
    computationSeed: 'seed.compute.fixture',
    bootstrapSeed: 'seed.bootstrap.fixture',
    traceDigest: 'trace.digest.fixture.early',
    coverageThresholdPpm: 800_000n,
    validTime: T_ASOF,
    knowableAt: T_PUBLISH,
    recordedAt: T_RECORD_EARLY,
    ...overrides,
  });
  const resultDigest = digestAnchoredMeasureResultRecord({ ...base, resultDigest: '' });
  return Object.freeze({ ...base, resultDigest });
}

const RESULT_EARLY = gapResult({ resultId: 'result.wave8.early' });

const RESULT_INSUFFICIENT_BASE = {
  resultId: 'result.wave8.insufficient',
  subjectNodeId: WAVE8_FIXTURE_SUBJECT,
  policyDomainId: WAVE8_FIXTURE_DOMAIN,
  lensId: WAVE8_FIXTURE_LENS_B,
  lensVersion: 'wave8.v1',
  asOfUtc: T_ASOF,
  outcome: 'INSUFFICIENT_EVIDENCE' as const,
  gapInterval: null,
  coverageKappaPpm: 100_000n,
  evidencedCommitmentCount: 1,
  dueCommitmentCount: 10,
  boardDecisionId: BOARD.decisionId,
  graphSnapshotDigest: 'graph.snapshot.digest.fixture',
  computationSeed: 'seed.compute.fixture',
  bootstrapSeed: 'seed.bootstrap.fixture',
  traceDigest: 'trace.digest.fixture.insufficient',
  coverageThresholdPpm: 800_000n,
  validTime: T_ASOF,
  knowableAt: T_PUBLISH,
  recordedAt: T_RECORD_EARLY,
};
const RESULT_INSUFFICIENT: MeasureResultRecord = Object.freeze({
  ...RESULT_INSUFFICIENT_BASE,
  resultDigest: digestAnchoredMeasureResultRecord({ ...RESULT_INSUFFICIENT_BASE, resultDigest: '' }),
});

const RESULT_LATE_KNOWN = gapResult({
  resultId: 'result.wave8.late_anchor',
  asOfUtc: T_ASOF_NEW,
  knowableAt: asUtcInstant('2026-06-11T00:00:00.000Z'),
  recordedAt: asUtcInstant('2026-06-11T12:00:00.000Z'),
  gapInterval: Object.freeze({
    p5Q32: 2n * Q32_SCALE / 10n,
    p50Q32: 3n * Q32_SCALE / 10n,
    p95Q32: 5n * Q32_SCALE / 10n,
  }),
  traceDigest: 'trace.digest.fixture.late',
});

const TRACE_EARLY_BODY = {
  resultDigest: RESULT_EARLY.resultDigest,
  subjectNodeId: WAVE8_FIXTURE_SUBJECT,
  policyDomainId: WAVE8_FIXTURE_DOMAIN,
  lensId: WAVE8_FIXTURE_LENS_A,
  asOfUtc: T_ASOF,
  commitmentNodeIds: Object.freeze(['commitment.node.1']),
  conductEventNodeIds: Object.freeze(['conduct.node.1']),
  gateDecisionIds: Object.freeze(['gate.decision.1']),
  evidenceBatchIds: Object.freeze(['batch.1']),
  boardDecisionId: BOARD.decisionId,
  explainabilityDigest: 'explain.digest.early',
  validTime: T_ASOF,
  knowableAt: T_PUBLISH,
  recordedAt: T_RECORD_EARLY,
};
const TRACE_EARLY: MeasureTraceRecord = Object.freeze({
  ...TRACE_EARLY_BODY,
  traceDigest: digestAnchoredMeasureTraceRecord({
    ...TRACE_EARLY_BODY,
    traceDigest: 'trace.digest.fixture.early',
  }),
});

const COMPARISON: LensComparisonRecord = Object.freeze({
  comparisonId: 'comparison.wave8.fixture',
  subjectNodeId: WAVE8_FIXTURE_SUBJECT,
  policyDomainId: WAVE8_FIXTURE_DOMAIN,
  asOfUtc: T_ASOF,
  lensIdA: WAVE8_FIXTURE_LENS_A,
  lensVersionA: 'wave8.v1',
  lensIdB: WAVE8_FIXTURE_LENS_B,
  lensVersionB: 'wave8.v1',
  disagreementQ32: 1n * Q32_SCALE / 20n,
  boardDecisionId: BOARD.decisionId,
  validTime: T_ASOF,
  knowableAt: T_PUBLISH,
  recordedAt: T_RECORD_EARLY,
});

function fixResultDigest(record: MeasureResultRecord): MeasureResultRecord {
  if (record.resultDigest.length > 0) {
    return record;
  }
  return Object.freeze({ ...record, resultDigest: digestAnchoredMeasureResultRecord(record) });
}

export function wave8AnchoredFixtureRecords(): readonly AnchoredCivicMeasureRecord[] {
  const insufficient = fixResultDigest(RESULT_INSUFFICIENT);
  const early = fixResultDigest(RESULT_EARLY);
  const late = fixResultDigest(RESULT_LATE_KNOWN);
  return Object.freeze([
    { kind: 'board_decision', record: BOARD },
    { kind: 'lens_version', record: LENS_A },
    { kind: 'lens_version', record: LENS_B },
    { kind: 'measure_trace', record: TRACE_EARLY },
    { kind: 'measure_result', record: early },
    { kind: 'measure_result', record: insufficient },
    { kind: 'measure_result', record: late },
    { kind: 'lens_comparison', record: COMPARISON },
  ]);
}

export const WAVE8_FIXTURE_TIMES = Object.freeze({
  T_PUBLISH,
  T_KNOW_LATE,
  T_RECORD_EARLY,
  T_RECORD_LATE,
  T_ASOF,
  T_ASOF_NEW,
});