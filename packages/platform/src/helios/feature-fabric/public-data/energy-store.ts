/**
 * Append-only EIA energy vintage store for multi-asset energy intelligence inputs.
 */

import type { UtcInstant } from '@solstice/domain';
import type { EiaEnergyVintageReading } from './eia/parse.ts';

export type HeliosEiaEnergyStore = {
  appendReadings(readings: readonly EiaEnergyVintageReading[]): void;
  readingsForSeries(seriesId: string): readonly EiaEnergyVintageReading[];
  knowableReadingsAt(seriesId: string, evaluationTimeUtc: UtcInstant): readonly EiaEnergyVintageReading[];
  revisionCountByPeriod(seriesId: string): Readonly<Record<string, number>>;
};

export function createHeliosEiaEnergyStore(): HeliosEiaEnergyStore {
  const rows: EiaEnergyVintageReading[] = [];

  return {
    appendReadings(batch) {
      rows.push(...batch);
    },
    readingsForSeries(seriesId) {
      return Object.freeze(rows.filter((r) => r.seriesId === seriesId));
    },
    knowableReadingsAt(seriesId, evaluationTimeUtc) {
      const evalMs = Date.parse(evaluationTimeUtc);
      return Object.freeze(
        rows.filter((r) => {
          if (r.seriesId !== seriesId) return false;
          const knowMs = Date.parse(r.knowableAt);
          return Number.isFinite(knowMs) && knowMs <= evalMs;
        }),
      );
    },
    revisionCountByPeriod(seriesId) {
      const counts: Record<string, number> = {};
      for (const row of rows.filter((r) => r.seriesId === seriesId)) {
        const periodKey = row.periodEnd.slice(0, 10);
        counts[periodKey] = (counts[periodKey] ?? 0) + 1;
      }
      return Object.freeze(counts);
    },
  };
}