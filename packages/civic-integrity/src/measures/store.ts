import { compareCodeUnits } from '../verification/fixed.ts';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import { measureVisibleAt } from './bitemporal.ts';
import { digestProjectionState } from './records.ts';
import type {
  BoardDecisionRecord,
  LensComparisonRecord,
  LensVersionRecord,
  MeasureResultRecord,
  MeasureTraceRecord,
} from './store-types.ts';
import {
  normalizeBoardDecision,
  normalizeLensComparison,
  normalizeLensVersion,
  normalizeMeasureResult,
  normalizeMeasureTrace,
} from './serialize.ts';

export type MeasureStoreAppendResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: 'DUPLICATE_ID' | 'VALIDATION_FAILED' | 'NON_CANONICAL_INSTANT' };

export type MeasureStoreSnapshot = Readonly<{
  readonly boardDecisions: readonly BoardDecisionRecord[];
  readonly lensVersions: readonly LensVersionRecord[];
  readonly measureResults: readonly MeasureResultRecord[];
  readonly lensComparisons: readonly LensComparisonRecord[];
  readonly measureTraces: readonly MeasureTraceRecord[];
  readonly digest: string;
}>;

export type MeasureStorePort = Readonly<{
  readonly appendBoardDecision: (record: BoardDecisionRecord) => MeasureStoreAppendResult | Promise<MeasureStoreAppendResult>;
  readonly appendLensVersion: (record: LensVersionRecord) => MeasureStoreAppendResult | Promise<MeasureStoreAppendResult>;
  readonly appendMeasureResult: (record: MeasureResultRecord) => MeasureStoreAppendResult | Promise<MeasureStoreAppendResult>;
  readonly appendLensComparison: (record: LensComparisonRecord) => MeasureStoreAppendResult | Promise<MeasureStoreAppendResult>;
  readonly appendMeasureTrace: (record: MeasureTraceRecord) => MeasureStoreAppendResult | Promise<MeasureStoreAppendResult>;
  readonly listBoardDecisions: () => readonly BoardDecisionRecord[] | Promise<readonly BoardDecisionRecord[]>;
  readonly listLensVersions: () => readonly LensVersionRecord[] | Promise<readonly LensVersionRecord[]>;
  readonly listMeasureResults: () => readonly MeasureResultRecord[] | Promise<readonly MeasureResultRecord[]>;
  readonly listLensComparisons: () => readonly LensComparisonRecord[] | Promise<readonly LensComparisonRecord[]>;
  readonly listMeasureTraces: () => readonly MeasureTraceRecord[] | Promise<readonly MeasureTraceRecord[]>;
  readonly snapshot: () => MeasureStoreSnapshot | Promise<MeasureStoreSnapshot>;
}>;

const T0 = asUtcInstant('2026-03-01T00:00:00.000Z');
const T1 = asUtcInstant('2026-03-02T00:00:00.000Z');
const T2 = asUtcInstant('2026-03-03T00:00:00.000Z');

function boardFixture(id: string, recordedAt: UtcInstant): BoardDecisionRecord {
  return Object.freeze({
    decisionId: id,
    lensVersion: 'cip.lens.fixture.v1',
    methodDigest: 'method.digest.fixture',
    approvingMemberIds: Object.freeze(['member.a']),
    recusalMemberIds: Object.freeze([]),
    dissentNotes: Object.freeze([]),
    limitations: Object.freeze(['simulation only']),
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt,
  });
}

async function storeApi(store: MeasureStorePort) {
  return {
    appendBoardDecision: async (record: BoardDecisionRecord) => {
      const result = await store.appendBoardDecision(record);
      assert.equal(result.ok, true, JSON.stringify(result));
    },
    snapshot: () => store.snapshot(),
  };
}

export async function runMeasureStoreContractSuite(
  createStore: () => MeasureStorePort | Promise<MeasureStorePort>,
): Promise<void> {
  const store = await storeApi(await createStore());
  await store.appendBoardDecision(boardFixture('decision-a', T1));
  await store.appendBoardDecision(boardFixture('decision-b', T2));

  const view = await store.snapshot();
  assert.equal(view.boardDecisions.length, 2);
  assert.equal(view.digest.length, 64);

  const fresh = await createStore();
  const bad = boardFixture('decision-bad', asUtcInstant('2026-03-01T00:00:00Z'));
  const reject = await fresh.appendBoardDecision(bad);
  assert.equal(reject.ok, false);
  if (reject.ok) {
    throw new Error('expected non-canonical instant rejection');
  }
  assert.equal(reject.code, 'NON_CANONICAL_INSTANT');

  const dup = await createStore();
  const first = await dup.appendBoardDecision(boardFixture('dup', T1));
  assert.equal(first.ok, true);
  const second = await dup.appendBoardDecision(boardFixture('dup', T2));
  assert.equal(second.ok, false);
  if (second.ok) {
    throw new Error('expected duplicate rejection');
  }
  assert.equal(second.code, 'DUPLICATE_ID');
}

export function registerMeasureStoreContractTests(
  title: string,
  createStore: () => MeasureStorePort | Promise<MeasureStorePort>,
): void {
  describe(title, () => {
    it('satisfies the shared measure store contract', async () => {
      await runMeasureStoreContractSuite(createStore);
    });
  });
}

function rejectNonCanonical(instants: readonly UtcInstant[]): MeasureStoreAppendResult | null {
  for (const instant of instants) {
    try {
      requireCanonicalCegUtcInstant(instant);
    } catch {
      return { ok: false, code: 'NON_CANONICAL_INSTANT' };
    }
  }
  return null;
}

export type InMemoryMeasureStore = MeasureStorePort & {
  readonly replaceAll: (snapshot: Omit<MeasureStoreSnapshot, 'digest'>) => void;
};

export function createInMemoryMeasureStore(
  seed: Partial<Omit<MeasureStoreSnapshot, 'digest'>> = {},
): InMemoryMeasureStore {
  const boardDecisions = new Map<string, BoardDecisionRecord>();
  const lensVersions = new Map<string, LensVersionRecord>();
  const measureResults = new Map<string, MeasureResultRecord>();
  const lensComparisons = new Map<string, LensComparisonRecord>();
  const measureTraces = new Map<string, MeasureTraceRecord>();

  const loadSeed = () => {
    for (const row of seed.boardDecisions ?? []) {
      boardDecisions.set(row.decisionId, row);
    }
    for (const row of seed.lensVersions ?? []) {
      lensVersions.set(`${row.lensId}\0${row.lensVersion}`, row);
    }
    for (const row of seed.measureResults ?? []) {
      measureResults.set(row.resultId, row);
    }
    for (const row of seed.lensComparisons ?? []) {
      lensComparisons.set(row.comparisonId, row);
    }
    for (const row of seed.measureTraces ?? []) {
      measureTraces.set(row.traceDigest, row);
    }
  };
  loadSeed();

  const buildSnapshot = (): MeasureStoreSnapshot => {
    const snap = Object.freeze({
      boardDecisions: Object.freeze([...boardDecisions.values()].sort((a, b) => compareCodeUnits(a.decisionId, b.decisionId))),
      lensVersions: Object.freeze(
        [...lensVersions.values()].sort((a, b) =>
          compareCodeUnits(`${a.lensId}\0${a.lensVersion}`, `${b.lensId}\0${b.lensVersion}`),
        ),
      ),
      measureResults: Object.freeze(
        [...measureResults.values()].sort((a, b) => compareCodeUnits(a.resultId, b.resultId)),
      ),
      lensComparisons: Object.freeze(
        [...lensComparisons.values()].sort((a, b) => compareCodeUnits(a.comparisonId, b.comparisonId)),
      ),
      measureTraces: Object.freeze(
        [...measureTraces.values()].sort((a, b) => compareCodeUnits(a.traceDigest, b.traceDigest)),
      ),
    });
    return Object.freeze({
      ...snap,
      digest: digestProjectionState(snap),
    });
  };

  const appendBoardDecision = (record: BoardDecisionRecord): MeasureStoreAppendResult => {
    const reject = rejectNonCanonical([record.validTime, record.knowableAt, record.recordedAt]);
    if (reject) {
      return reject;
    }
    if (boardDecisions.has(record.decisionId)) {
      return { ok: false, code: 'DUPLICATE_ID' };
    }
    try {
      boardDecisions.set(record.decisionId, normalizeBoardDecision(record));
      return { ok: true };
    } catch {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
  };

  const appendLensVersion = (record: LensVersionRecord): MeasureStoreAppendResult => {
    const reject = rejectNonCanonical([record.validTime, record.knowableAt, record.recordedAt]);
    if (reject) {
      return reject;
    }
    const key = `${record.lensId}\0${record.lensVersion}`;
    if (lensVersions.has(key)) {
      return { ok: false, code: 'DUPLICATE_ID' };
    }
    try {
      lensVersions.set(key, normalizeLensVersion(record));
      return { ok: true };
    } catch {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
  };

  const appendMeasureResult = (record: MeasureResultRecord): MeasureStoreAppendResult => {
    const reject = rejectNonCanonical([record.validTime, record.knowableAt, record.recordedAt, record.asOfUtc]);
    if (reject) {
      return reject;
    }
    if (measureResults.has(record.resultId)) {
      return { ok: false, code: 'DUPLICATE_ID' };
    }
    try {
      measureResults.set(record.resultId, normalizeMeasureResult(record));
      return { ok: true };
    } catch {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
  };

  const appendLensComparison = (record: LensComparisonRecord): MeasureStoreAppendResult => {
    const reject = rejectNonCanonical([record.validTime, record.knowableAt, record.recordedAt, record.asOfUtc]);
    if (reject) {
      return reject;
    }
    if (lensComparisons.has(record.comparisonId)) {
      return { ok: false, code: 'DUPLICATE_ID' };
    }
    try {
      lensComparisons.set(record.comparisonId, normalizeLensComparison(record));
      return { ok: true };
    } catch {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
  };

  const appendMeasureTrace = (record: MeasureTraceRecord): MeasureStoreAppendResult => {
    const reject = rejectNonCanonical([record.validTime, record.knowableAt, record.recordedAt, record.asOfUtc]);
    if (reject) {
      return reject;
    }
    if (measureTraces.has(record.traceDigest)) {
      return { ok: false, code: 'DUPLICATE_ID' };
    }
    try {
      measureTraces.set(record.traceDigest, normalizeMeasureTrace(record));
      return { ok: true };
    } catch {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
  };

  const replaceAll = (snapshot: Omit<MeasureStoreSnapshot, 'digest'>) => {
    boardDecisions.clear();
    lensVersions.clear();
    measureResults.clear();
    lensComparisons.clear();
    measureTraces.clear();
    for (const row of snapshot.boardDecisions) {
      boardDecisions.set(row.decisionId, row);
    }
    for (const row of snapshot.lensVersions) {
      lensVersions.set(`${row.lensId}\0${row.lensVersion}`, row);
    }
    for (const row of snapshot.measureResults) {
      measureResults.set(row.resultId, row);
    }
    for (const row of snapshot.lensComparisons) {
      lensComparisons.set(row.comparisonId, row);
    }
    for (const row of snapshot.measureTraces) {
      measureTraces.set(row.traceDigest, row);
    }
  };

  return Object.freeze({
    appendBoardDecision,
    appendLensVersion,
    appendMeasureResult,
    appendLensComparison,
    appendMeasureTrace,
    listBoardDecisions: () => buildSnapshot().boardDecisions,
    listLensVersions: () => buildSnapshot().lensVersions,
    listMeasureResults: () => buildSnapshot().measureResults,
    listLensComparisons: () => buildSnapshot().lensComparisons,
    listMeasureTraces: () => buildSnapshot().measureTraces,
    snapshot: buildSnapshot,
    replaceAll,
  });
}

export function filterBoardDecisions(
  records: readonly BoardDecisionRecord[],
  mode: Parameters<typeof measureVisibleAt>[1],
  at: UtcInstant,
): readonly BoardDecisionRecord[] {
  return Object.freeze(records.filter((row) => measureVisibleAt(row, mode, at)));
}