import { compareCodeUnits } from '../verification/fixed.ts';
import type { UtcInstant } from '@solstice/domain';

import { compareUtcInstant } from '../graph/time.ts';
import type { MeasureBitemporal, MeasureReadMode } from './store-types.ts';

export function measureVisibleAt(record: MeasureBitemporal, mode: MeasureReadMode, at: UtcInstant): boolean {
  if (mode === 'asKnown') {
    return compareUtcInstant(record.recordedAt, at) <= 0;
  }
  return compareUtcInstant(record.knowableAt, at) <= 0;
}

export function selectLatestMeasureResults<T extends MeasureBitemporal & { readonly resultId?: string }>(
  records: readonly T[],
  mode: MeasureReadMode,
  at: UtcInstant,
  keyOf: (row: T) => string,
): readonly T[] {
  const visible = records.filter((row) => measureVisibleAt(row, mode, at));
  const buckets = new Map<string, T[]>();
  for (const row of visible) {
    const key = keyOf(row);
    const bucket = buckets.get(key) ?? [];
    bucket.push(row);
    buckets.set(key, bucket);
  }
  const picked: T[] = [];
  for (const bucket of buckets.values()) {
    const latest = bucket.reduce((best, next) => {
      const recorded = compareUtcInstant(next.recordedAt, best.recordedAt);
      if (recorded !== 0) {
        return recorded > 0 ? next : best;
      }
      return compareCodeUnits(keyOf(next), keyOf(best)) >= 0 ? next : best;
    });
    picked.push(latest);
  }
  return Object.freeze(picked.sort((a, b) => compareCodeUnits(keyOf(a), keyOf(b))));
}