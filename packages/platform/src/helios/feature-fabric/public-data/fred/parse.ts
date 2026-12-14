import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import type { MacroSeriesReadingInput } from '../../macro-intelligence/types.ts';
import {
  resolveSeriesKeyFromProviderId,
  US_MACRO_SERIES_CATALOG,
  type CatalogSeriesEntry,
} from '../../macro-intelligence/series-catalog.ts';

export type FredObservationRow = {
  readonly realtime_start: string;
  readonly realtime_end: string;
  readonly date: string;
  readonly value: string;
};

export type FredObservationsPayload = {
  readonly observations?: readonly FredObservationRow[];
};

const MACRO_ENTITLEMENT = Object.freeze({
  entitlementClass: 'provider_feed_delayed' as const,
  sourceProvider: 'fred',
  commercialUseStatus: 'permitted' as const,
});

function catalogForFredSeries(fredSeriesId: string): CatalogSeriesEntry | null {
  for (const entry of Object.values(US_MACRO_SERIES_CATALOG)) {
    if (entry.fredSeriesId === fredSeriesId) {
      return entry;
    }
  }
  return null;
}

function parseFredNumeric(value: string): number | null {
  if (value === '.' || value.trim() === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function fredObservationDateToPeriodEnd(observationDate: string): UtcInstant {
  return asUtcInstant(`${observationDate}T23:59:59.000Z`);
}

/** Release knowability — realtime_start is when this vintage became public on FRED. */
export function fredRealtimeStartToKnowableAt(realtimeStart: string): UtcInstant {
  return asUtcInstant(`${realtimeStart}T14:00:00.000Z`);
}

export function valueMinorFromFredValue(value: number, scale: CatalogSeriesEntry['valueScale']): bigint {
  switch (scale) {
    case 'percent_bps':
      return BigInt(Math.round(value * 100));
    case 'index_scaled':
      return BigInt(Math.round(value * 1000));
    case 'level_scaled':
      return BigInt(Math.round(value * 100));
    default:
      return BigInt(Math.round(value * 100));
  }
}

export function parseFredObservationsToReadings(input: {
  readonly fredSeriesId: string;
  readonly payload: FredObservationsPayload;
  readonly sunreyArrivalTime: UtcInstant;
  readonly providerAvailabilityTime?: UtcInstant;
}): readonly MacroSeriesReadingInput[] {
  const catalog = catalogForFredSeries(input.fredSeriesId);
  const seriesKey = resolveSeriesKeyFromProviderId({ providerId: 'fred', seriesId: input.fredSeriesId });
  if (!catalog || !seriesKey) {
    return Object.freeze([]);
  }

  const rows = input.payload.observations ?? [];
  const byPeriod = new Map<string, FredObservationRow[]>();
  for (const row of rows) {
    const numeric = parseFredNumeric(row.value);
    if (numeric === null) continue;
    const list = byPeriod.get(row.date) ?? [];
    list.push(row);
    byPeriod.set(row.date, list);
  }

  const readings: MacroSeriesReadingInput[] = [];
  for (const [observationDate, vintages] of byPeriod) {
    const ordered = [...vintages].sort((a, b) => a.realtime_start.localeCompare(b.realtime_start));
    const periodEnd = fredObservationDateToPeriodEnd(observationDate);
    const revisionChainId = `fred.${input.fredSeriesId}.${observationDate}`;
    ordered.forEach((vintage, revisionSequence) => {
      const numeric = parseFredNumeric(vintage.value);
      if (numeric === null) return;
      const knowableAt = fredRealtimeStartToKnowableAt(vintage.realtime_start);
      const providerAvailabilityTime = input.providerAvailabilityTime ?? knowableAt;
      readings.push(
        Object.freeze({
          seriesKey,
          periodEnd,
          valueMinor: valueMinorFromFredValue(numeric, catalog.valueScale),
          scheduledReleaseTime: null,
          actualPublicationTime: knowableAt,
          providerAvailabilityTime,
          sunreyArrivalTime: input.sunreyArrivalTime,
          knowableAt,
          revisionSequence,
          revisionChainId,
          observationRef: `obs.fred.${input.fredSeriesId}.${observationDate}.v${revisionSequence}`,
          evidenceRef: `evidence:fred:${input.fredSeriesId}:${observationDate}:v${revisionSequence}`,
          source: Object.freeze({
            providerId: 'fred',
            seriesId: input.fredSeriesId,
            capability: 'macroeconomic_indicators',
          }),
          entitlement: MACRO_ENTITLEMENT,
          releaseType: catalog.defaultReleaseType,
        }),
      );
    });
  }

  return Object.freeze(readings);
}