import type { UtcInstant } from '@solstice/domain';
import {
  ingestSecFundamentalSubmissions,
  mapSecObservationsToHeliosFacts,
} from '@solstice/external-data';

import type { HeliosFundamentalFeatureFabric } from '../service.ts';
import type { PointInTimeMacroIntelligenceFabric } from '../macro-intelligence/fabric.ts';
import type { MacroSeriesReadingInput } from '../macro-intelligence/types.ts';
import type { MacroEventIntelligenceFabric } from '../../multi-asset/event-intelligence/fabric.ts';
import type { EiaEnergyVintageReading } from './eia/parse.ts';
import { eiaCrudeInventoryToMacroEvent } from './eia/parse.ts';
import type { HeliosEiaEnergyStore } from './energy-store.ts';
import type { SecEdgarSubmissionRecord } from '@solstice/external-data';

export type HeliosPublicDataIngestTargets = {
  readonly macroFabric: PointInTimeMacroIntelligenceFabric;
  readonly fundamentalFabric: HeliosFundamentalFeatureFabric;
  readonly energyStore: HeliosEiaEnergyStore;
  readonly macroEventFabric?: MacroEventIntelligenceFabric | null;
};

export function ingestMacroReadings(
  targets: HeliosPublicDataIngestTargets,
  readings: readonly MacroSeriesReadingInput[],
): { readonly ingested: number; readonly failures: number } {
  let ingested = 0;
  let failures = 0;
  for (const reading of readings) {
    const result = targets.macroFabric.ingestReading(reading);
    if (result.ok) {
      ingested += 1;
    } else {
      failures += 1;
    }
  }
  return Object.freeze({ ingested, failures });
}

export function ingestSecSubmissions(
  targets: HeliosPublicDataIngestTargets,
  submissions: readonly SecEdgarSubmissionRecord[],
): { readonly factCount: number } {
  const materialized = ingestSecFundamentalSubmissions(submissions);
  const facts = mapSecObservationsToHeliosFacts(materialized.observations).map((fact) =>
    Object.freeze({
      ...fact,
      knowableAt: fact.knowableAt as UtcInstant,
    }),
  );
  targets.fundamentalFabric.ingestFacts(facts);
  return Object.freeze({ factCount: facts.length });
}

export function ingestEiaEnergyReadings(
  targets: HeliosPublicDataIngestTargets,
  readings: readonly EiaEnergyVintageReading[],
  sealedAt: UtcInstant,
): { readonly ingested: number } {
  targets.energyStore.appendReadings(readings);
  if (targets.macroEventFabric) {
    for (const reading of readings) {
      targets.macroEventFabric.ingest(eiaCrudeInventoryToMacroEvent(reading), sealedAt);
    }
  }
  return Object.freeze({ ingested: readings.length });
}