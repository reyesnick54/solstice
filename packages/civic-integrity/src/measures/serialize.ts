import { commitCanonical } from '@solstice/sunrey-chain';

import { canonicalizeCegUtcInstant, requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type {
  BoardDecisionRecord,
  LensComparisonRecord,
  LensVersionRecord,
  MeasureResultRecord,
  MeasureTraceRecord,
} from './store-types.ts';

function normalizeTimes<T extends { readonly validTime: string; readonly knowableAt: string; readonly recordedAt: string }>(
  row: T,
): T {
  const validTime = canonicalizeCegUtcInstant(row.validTime);
  const knowableAt = canonicalizeCegUtcInstant(row.knowableAt);
  const recordedAt = canonicalizeCegUtcInstant(row.recordedAt);
  if (recordedAt < knowableAt) {
    throw new Error('recordedAt precedes knowableAt');
  }
  return Object.freeze({ ...row, validTime, knowableAt, recordedAt });
}

export function normalizeBoardDecision(record: BoardDecisionRecord): BoardDecisionRecord {
  return normalizeTimes(record);
}

export function normalizeLensVersion(record: LensVersionRecord): LensVersionRecord {
  return normalizeTimes(record);
}

export function normalizeMeasureResult(record: MeasureResultRecord): MeasureResultRecord {
  const base = normalizeTimes(record);
  requireCanonicalCegUtcInstant(base.asOfUtc);
  if (base.outcome === 'GAP_INTERVAL' && base.gapInterval === null) {
    throw new Error('GAP_INTERVAL requires gapInterval');
  }
  if (base.outcome !== 'GAP_INTERVAL' && base.gapInterval !== null) {
    throw new Error('non-gap outcomes must not carry gapInterval');
  }
  if (base.coverageKappaPpm < base.coverageThresholdPpm && base.outcome === 'GAP_INTERVAL') {
    throw new Error('coverage below threshold cannot publish gap interval');
  }
  return base;
}

export function normalizeLensComparison(record: LensComparisonRecord): LensComparisonRecord {
  return normalizeTimes(record);
}

export function normalizeMeasureTrace(record: MeasureTraceRecord): MeasureTraceRecord {
  return normalizeTimes(record);
}

export function measureEntityCanonicalJson(record: Record<string, unknown>): string {
  return commitCanonical(record);
}

export function parseMeasureEntityCanonical<T>(canonical: string): T {
  return JSON.parse(canonical) as T;
}