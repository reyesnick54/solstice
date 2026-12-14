import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import type { IngestMacroEventInput } from '../../../multi-asset/event-intelligence/types.ts';

export type EiaDataRow = {
  readonly period: string;
  readonly value: number | string | null;
  readonly 'series-description'?: string;
};

export type EiaSeriesPayload = {
  readonly response?: {
    readonly data?: readonly EiaDataRow[];
    readonly name?: string;
  };
};

export const EIA_PETROLEUM_SERIES = Object.freeze({
  crudeStocks: 'PET.WCESTUS1.W',
  gasolineStocks: 'PET.WGTSTUS1.W',
  naturalGasStorage: 'NG.NW2_EPG0_SWO_R48_BCF.W',
} as const);

export type EiaEnergyVintageReading = {
  readonly seriesId: string;
  readonly periodEnd: UtcInstant;
  readonly valueMinor: bigint;
  readonly knowableAt: UtcInstant;
  readonly providerAvailabilityTime: UtcInstant;
  readonly sunreyArrivalTime: UtcInstant;
  readonly revisionSequence: number;
  readonly revisionChainId: string;
  readonly observationRef: string;
  readonly evidenceRef: string;
};

export function eiaPeriodToKnowableAt(period: string): UtcInstant {
  if (period.length >= 10) {
    return asUtcInstant(`${period.slice(0, 10)}T15:30:00.000Z`);
  }
  return asUtcInstant(`${period}T15:30:00.000Z`);
}

function parseEiaNumeric(value: number | string | null): number | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function parseEiaSeriesToEnergyReadings(input: {
  readonly seriesId: string;
  readonly payload: EiaSeriesPayload;
  readonly sunreyArrivalTime: UtcInstant;
  readonly existingRevisionCountByPeriod?: Readonly<Record<string, number>>;
}): readonly EiaEnergyVintageReading[] {
  const rows = input.payload.response?.data ?? [];
  const readings: EiaEnergyVintageReading[] = [];
  for (const row of rows) {
    const numeric = parseEiaNumeric(row.value);
    if (numeric === null) continue;
    const period = row.period;
    const priorCount = input.existingRevisionCountByPeriod?.[period] ?? 0;
    const revisionSequence = priorCount;
    const knowableAt = eiaPeriodToKnowableAt(period);
    const periodEnd = asUtcInstant(`${period.slice(0, 10)}T23:59:59.000Z`);
    const revisionChainId = `eia.${input.seriesId}.${period}`;
    readings.push(
      Object.freeze({
        seriesId: input.seriesId,
        periodEnd,
        valueMinor: BigInt(Math.round(numeric * 100)),
        knowableAt,
        providerAvailabilityTime: knowableAt,
        sunreyArrivalTime: input.sunreyArrivalTime,
        revisionSequence,
        revisionChainId,
        observationRef: `obs.eia.${input.seriesId}.${period}.v${revisionSequence}`,
        evidenceRef: `evidence:eia:${input.seriesId}:${period}:v${revisionSequence}`,
      }),
    );
  }
  return Object.freeze(readings);
}

export function eiaCrudeInventoryToMacroEvent(reading: EiaEnergyVintageReading): IngestMacroEventInput {
  const expiresAt = asUtcInstant(new Date(Date.parse(reading.knowableAt) + 7 * 24 * 60 * 60 * 1000).toISOString());
  return Object.freeze({
    eventId: `m14.eia.${reading.seriesId}.${reading.periodEnd.slice(0, 10)}.v${reading.revisionSequence}`,
    eventType: 'observed_release',
    domain: 'crude_inventory',
    title: `EIA ${reading.seriesId} weekly observation`,
    description: `EIA petroleum / gas series ${reading.seriesId}`,
    jurisdiction: 'US',
    region: 'North America',
    affectedAssetClasses: Object.freeze(['commodity', 'equity']),
    affectedInstrumentIds: Object.freeze([]),
    scheduledTime: null,
    observedTime: reading.knowableAt,
    arrivalTime: reading.sunreyArrivalTime,
    knowableAt: reading.knowableAt,
    source: 'EIA_OPEN_DATA',
    provenance: Object.freeze({
      providerId: 'eia',
      sourceId: reading.seriesId,
      sourceUrl: 'https://www.eia.gov/opendata/',
      rawPayloadHash: reading.revisionChainId,
      upstreamSourceRef: reading.observationRef,
      ingestionId: reading.observationRef,
    }),
    confidence: 'HIGH',
    expectedValues: Object.freeze([]),
    actualValues: Object.freeze([
      Object.freeze({
        metricId: reading.seriesId,
        unit: 'minor',
        valueMinorUnits: reading.valueMinor,
        valueText: reading.valueMinor.toString(),
        layer: 'source_fact',
        sourceId: 'eia',
        knowableAt: reading.knowableAt,
      }),
    ]),
    evidenceRefs: Object.freeze([
      Object.freeze({
        evidenceId: reading.evidenceRef,
        layer: 'source_fact',
        sourceId: 'eia',
        arrivalTime: reading.sunreyArrivalTime,
        knowableAt: reading.knowableAt,
        excerptHash: null,
      }),
    ]),
    relevanceWindow: Object.freeze({
      preEventMinutes: 30,
      postEventMinutes: 120,
      expiresAt,
    }),
    knowledgeLayer: 'source_fact',
  });
}