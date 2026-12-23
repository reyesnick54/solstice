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

function sortKeys(value: unknown): unknown {
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  const obj = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort()) {
    out[key] = sortKeys(obj[key]);
  }
  return out;
}

export function measureEntityCanonicalJson(record: Record<string, unknown>): string {
  return JSON.stringify(sortKeys(record));
}

function reviveMeasureBigInts(record: Record<string, unknown>): void {
  for (const key of [
    'coverageKappaPpm',
    'coverageThresholdPpm',
    'disagreementQ32',
  ] as const) {
    if (typeof record[key] === 'string') {
      record[key] = BigInt(record[key] as string);
    }
  }
  const gap = record.gapInterval;
  if (gap && typeof gap === 'object') {
    const gapRecord = gap as Record<string, unknown>;
    for (const part of ['p5Q32', 'p50Q32', 'p95Q32'] as const) {
      if (typeof gapRecord[part] === 'string') {
        gapRecord[part] = BigInt(gapRecord[part] as string);
      }
    }
  }
}

export function parseMeasureEntityCanonical<T>(canonical: string): T {
  const parsed = JSON.parse(canonical) as Record<string, unknown>;
  reviveMeasureBigInts(parsed);
  return parsed as T;
}