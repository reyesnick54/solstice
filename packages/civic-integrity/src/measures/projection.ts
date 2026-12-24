import { compareCodeUnits } from '../verification/fixed.ts';
import type { AnchoredCivicMeasureRecord } from './records.ts';
import {
  digestAnchoredMeasureResultRecord,
  digestAnchoredMeasureTraceRecord,
} from './records.ts';
import type { MeasureStorePort, MeasureStoreSnapshot } from './store.ts';
import { createInMemoryMeasureStore } from './store.ts';

export async function projectAnchoredRecords(records: readonly AnchoredCivicMeasureRecord[]): Promise<MeasureStoreSnapshot> {
  const store = createInMemoryMeasureStore();
  const ordered = [...records].sort((a, b) => compareCodeUnits(primaryKey(a), primaryKey(b)));
  for (const item of ordered) {
    const result = await appendAnchored(store, item);
    if (!result.ok) {
      throw new Error(`projection failed for ${primaryKey(item)}: ${result.code}`);
    }
  }
  return store.snapshot();
}

export async function rebuildMeasureStoreFromAnchored(
  records: readonly AnchoredCivicMeasureRecord[],
): Promise<MeasureStoreSnapshot> {
  return projectAnchoredRecords(records);
}

export async function applyIncrementalAnchored(
  store: MeasureStorePort,
  records: readonly AnchoredCivicMeasureRecord[],
): Promise<MeasureStoreSnapshot> {
  const ordered = [...records].sort((a, b) => compareCodeUnits(primaryKey(a), primaryKey(b)));
  for (const item of ordered) {
    const result = await appendAnchored(store, item);
    if (!result.ok) {
      throw new Error(`incremental projection failed for ${primaryKey(item)}: ${result.code}`);
    }
  }
  return store.snapshot();
}

function primaryKey(item: AnchoredCivicMeasureRecord): string {
  switch (item.kind) {
    case 'board_decision':
      return `board\0${item.record.decisionId}`;
    case 'lens_version':
      return `lens\0${item.record.lensId}\0${item.record.lensVersion}`;
    case 'measure_result':
      return `result\0${item.record.resultId}`;
    case 'lens_comparison':
      return `comparison\0${item.record.comparisonId}`;
    case 'measure_trace':
      return `trace\0${item.record.traceDigest}`;
    default: {
      const _exhaustive: never = item;
      return String(_exhaustive);
    }
  }
}

async function appendAnchored(store: MeasureStorePort, item: AnchoredCivicMeasureRecord) {
  switch (item.kind) {
    case 'board_decision':
      return store.appendBoardDecision(item.record);
    case 'lens_version':
      return store.appendLensVersion(item.record);
    case 'measure_result': {
      const withDigest = Object.freeze({
        ...item.record,
        resultDigest: item.record.resultDigest || digestAnchoredMeasureResultRecord(item.record),
      });
      return store.appendMeasureResult(withDigest);
    }
    case 'lens_comparison':
      return store.appendLensComparison(item.record);
    case 'measure_trace': {
      const withDigest = Object.freeze({
        ...item.record,
        traceDigest: item.record.traceDigest || digestAnchoredMeasureTraceRecord(item.record),
      });
      return store.appendMeasureTrace(withDigest);
    }
    default: {
      const _exhaustive: never = item;
      return _exhaustive;
    }
  }
}