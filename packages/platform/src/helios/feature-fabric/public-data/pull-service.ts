import type { UtcInstant } from '@solstice/domain';
import { US_MACRO_SERIES_CATALOG } from '../macro-intelligence/series-catalog.ts';
import { createHeliosFundamentalFeatureFabric } from '../service.ts';
import { createPointInTimeMacroIntelligenceFabric } from '../macro-intelligence/fabric.ts';
import { createMacroEventIntelligenceFabric } from '../../multi-asset/event-intelligence/fabric.ts';
import { parseFredObservationsToReadings } from './fred/parse.ts';
import { parseCompanyFactsToSubmissions } from './sec-edgar/parse.ts';
import {
  EIA_PETROLEUM_SERIES,
  parseEiaSeriesToEnergyReadings,
  type EiaSeriesPayload,
} from './eia/parse.ts';
import { createHeliosEiaEnergyStore } from './energy-store.ts';
import {
  ingestEiaEnergyReadings,
  ingestMacroReadings,
  ingestSecSubmissions,
  type HeliosPublicDataIngestTargets,
} from './ingest-bridge.ts';
import {
  shouldRunDailyPublicDataPull,
  shouldRunEdgarFilingsPull,
} from './scheduler.ts';
import { HELIOS_PUBLIC_EQUITY_UNIVERSE } from './universe.ts';
import type { FredObservationsPayload } from './fred/parse.ts';
import type { SecCompanyFactsPayload } from './live/sec-edgar-transport.ts';

export type HeliosPublicDataPullPorts = {
  readonly fetchFredSeries: (fredSeriesId: string) => Promise<FredObservationsPayload>;
  readonly fetchCompanyFacts: (cik: string) => Promise<SecCompanyFactsPayload>;
  readonly fetchEiaPetroleum: (seriesId: string) => Promise<EiaSeriesPayload>;
};

export type HeliosPublicDataPullState = {
  readonly lastDailyPullAt: UtcInstant | null;
  readonly lastEdgarPullAt: UtcInstant | null;
};

export type HeliosPublicDataFabricBundle = {
  readonly targets: HeliosPublicDataIngestTargets;
  readonly state: HeliosPublicDataPullState;
};

export function createHeliosPublicDataFabricBundle(): HeliosPublicDataFabricBundle {
  const macroFabric = createPointInTimeMacroIntelligenceFabric({ syncM14OnIngest: false });
  const fundamentalFabric = createHeliosFundamentalFeatureFabric();
  const energyStore = createHeliosEiaEnergyStore();
  const macroEventFabric = createMacroEventIntelligenceFabric();
  return Object.freeze({
    targets: Object.freeze({
      macroFabric,
      fundamentalFabric,
      energyStore,
      macroEventFabric,
    }),
    state: Object.freeze({
      lastDailyPullAt: null,
      lastEdgarPullAt: null,
    }),
  });
}

function fredSeriesIdsForDailyPull(): readonly string[] {
  const ids = new Set<string>();
  for (const entry of Object.values(US_MACRO_SERIES_CATALOG)) {
    if (entry.fredSeriesId) ids.add(entry.fredSeriesId);
  }
  return Object.freeze([...ids]);
}

export async function runDailyPublicDataPull(input: {
  readonly ports: HeliosPublicDataPullPorts;
  readonly bundle: HeliosPublicDataFabricBundle;
  readonly nowUtc: UtcInstant;
}): Promise<HeliosPublicDataFabricBundle> {
  const { ports, nowUtc } = input;
  let bundle = input.bundle;
  const arrivals = nowUtc;

  const macroReadings = [];
  for (const seriesId of fredSeriesIdsForDailyPull()) {
    const payload = await ports.fetchFredSeries(seriesId);
    macroReadings.push(...parseFredObservationsToReadings({ fredSeriesId: seriesId, payload, sunreyArrivalTime: arrivals }));
  }
  ingestMacroReadings(bundle.targets, macroReadings);

  for (const issuer of HELIOS_PUBLIC_EQUITY_UNIVERSE) {
    const facts = await ports.fetchCompanyFacts(issuer.cik);
    const submissions = parseCompanyFactsToSubmissions({ issuer, payload: facts, arrivalTime: arrivals });
    ingestSecSubmissions(bundle.targets, submissions);
  }

  for (const seriesId of Object.values(EIA_PETROLEUM_SERIES)) {
    const revisionMap = bundle.targets.energyStore.revisionCountByPeriod(seriesId);
    const payload = await ports.fetchEiaPetroleum(seriesId);
    const readings = parseEiaSeriesToEnergyReadings({
      seriesId,
      payload,
      sunreyArrivalTime: arrivals,
      existingRevisionCountByPeriod: revisionMap,
    });
    ingestEiaEnergyReadings(bundle.targets, readings, nowUtc);
  }

  return Object.freeze({
    ...bundle,
    state: Object.freeze({
      lastDailyPullAt: nowUtc,
      lastEdgarPullAt: bundle.state.lastEdgarPullAt,
    }),
  });
}

export async function runEdgarFilingsPull(input: {
  readonly ports: HeliosPublicDataPullPorts;
  readonly bundle: HeliosPublicDataFabricBundle;
  readonly nowUtc: UtcInstant;
}): Promise<HeliosPublicDataFabricBundle> {
  const { ports, nowUtc } = input;
  let bundle = input.bundle;
  for (const issuer of HELIOS_PUBLIC_EQUITY_UNIVERSE) {
    const facts = await ports.fetchCompanyFacts(issuer.cik);
    const submissions = parseCompanyFactsToSubmissions({
      issuer,
      payload: facts,
      arrivalTime: nowUtc,
    });
    ingestSecSubmissions(bundle.targets, submissions);
  }
  return Object.freeze({
    ...bundle,
    state: Object.freeze({
      lastDailyPullAt: bundle.state.lastDailyPullAt,
      lastEdgarPullAt: nowUtc,
    }),
  });
}

export async function tickHeliosPublicDataSchedule(input: {
  readonly ports: HeliosPublicDataPullPorts;
  readonly bundle: HeliosPublicDataFabricBundle;
  readonly nowUtc: UtcInstant;
}): Promise<HeliosPublicDataFabricBundle> {
  let bundle = input.bundle;
  if (shouldRunDailyPublicDataPull(input.nowUtc, bundle.state.lastDailyPullAt)) {
    bundle = await runDailyPublicDataPull({ ...input, bundle });
  }
  if (shouldRunEdgarFilingsPull(input.nowUtc, bundle.state.lastEdgarPullAt)) {
    bundle = await runEdgarFilingsPull({ ...input, bundle });
  }
  return bundle;
}