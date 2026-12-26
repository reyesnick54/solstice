/**
 * HELIOS helios.data.public — fixture parsing, vintages, knowable-at, live adapter gating.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { createActiveCapabilityActivationStore } from '../packages/config/src/capability-activation-state-machine.ts';
import { assertLiveCapabilityActive } from '../packages/config/src/live-capabilities.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import {
  createHeliosPublicDataFabricBundle,
  parseCompanyFactsToSubmissions,
  parseEiaSeriesToEnergyReadings,
  parseFredObservationsToReadings,
  shouldRunEdgarFilingsPull,
  HELIOS_PUBLIC_EQUITY_UNIVERSE,
  ingestMacroReadings,
  ingestSecSubmissions,
} from '../packages/platform/src/helios/feature-fabric/public-data/index.ts';
import { HeliosEiaLiveTransport } from '../packages/platform/src/helios/feature-fabric/public-data/live/eia-transport.ts';
import { HeliosFredLiveTransport } from '../packages/platform/src/helios/feature-fabric/public-data/live/fred-transport.ts';
import { HeliosSecEdgarLiveTransport } from '../packages/platform/src/helios/feature-fabric/public-data/live/sec-edgar-transport.ts';
import { EIA_PETROLEUM_SERIES } from '../packages/platform/src/helios/feature-fabric/public-data/eia/parse.ts';
import { isFeatureVisibleAt } from '../packages/platform/src/helios/feature-fabric/knowable-at.ts';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../packages/platform/src/helios/feature-fabric/public-data/fixtures');

const LIVE_ENV = Object.freeze({
  SUNREY_LIVE_CAPABILITIES: 'helios.data.public',
  SUNREY_LIVE_AUTHORIZED_BY: 'Nick, fixture test',
  SUNREY_FRED_API_KEY: 'fixture-fred-key',
  SUNREY_EIA_API_KEY: 'fixture-eia-key',
  SUNREY_SEC_USER_AGENT: 'SunRey-HELIOS contact@sunrey.example',
});
const LIVE_ACTIVATION_STORE = createActiveCapabilityActivationStore(['helios.data.public']);
const LIVE_CAPABILITY_OPTIONS = { activationStore: LIVE_ACTIVATION_STORE };

describe('HELIOS public data (helios.data.public)', () => {
  it('live transports refuse construction when capability is inactive', () => {
    assert.throws(() => new HeliosFredLiveTransport({ env: {} }), /not active/);
    assert.throws(() => new HeliosSecEdgarLiveTransport({ env: {} }), /not active/);
    assert.throws(() => new HeliosEiaLiveTransport({ env: {} }), /not active/);
  });

  it('live transports construct when capability and credentials are present', () => {
    assert.doesNotThrow(() => new HeliosFredLiveTransport({ env: LIVE_ENV, activationStore: LIVE_ACTIVATION_STORE }));
    assert.doesNotThrow(() => new HeliosSecEdgarLiveTransport({ env: LIVE_ENV, activationStore: LIVE_ACTIVATION_STORE }));
    assert.doesNotThrow(() => new HeliosEiaLiveTransport({ env: LIVE_ENV, activationStore: LIVE_ACTIVATION_STORE }));
    assert.doesNotThrow(() => assertLiveCapabilityActive('helios.data.public', LIVE_ENV, LIVE_CAPABILITY_OPTIONS));
  });

  it('parses FRED vintages into separate revision sequences with release-time knowableAt', () => {
    const payload = JSON.parse(readFileSync(join(FIXTURES, 'fred-cpi-vintages.json'), 'utf8'));
    const arrival = asUtcInstant('2026-03-29T12:00:00.000Z');
    const readings = parseFredObservationsToReadings({
      fredSeriesId: 'CPIAUCSL',
      payload,
      sunreyArrivalTime: arrival,
    });
    assert.equal(readings.length, 2);
    assert.equal(readings[0]!.revisionSequence, 0);
    assert.equal(readings[1]!.revisionSequence, 1);
    assert.equal(readings[0]!.knowableAt, asUtcInstant('2026-02-12T14:00:00.000Z'));
    assert.equal(readings[1]!.knowableAt, asUtcInstant('2026-03-28T14:00:00.000Z'));
    assert.notEqual(readings[0]!.observationRef, readings[1]!.observationRef);
  });

  it('ingests SEC facts into fundamental store with filing knowableAt', () => {
    const payload = JSON.parse(readFileSync(join(FIXTURES, 'sec-companyfacts-mini.json'), 'utf8'));
    const issuer = HELIOS_PUBLIC_EQUITY_UNIVERSE[0]!;
    const submissions = parseCompanyFactsToSubmissions({
      issuer,
      payload,
      arrivalTime: asUtcInstant('2026-01-01T00:00:00.000Z'),
    });
    assert.equal(submissions.length, 1);
    const bundle = createHeliosPublicDataFabricBundle();
    const { factCount } = ingestSecSubmissions(bundle.targets, submissions);
    assert.ok(factCount > 0);
    const evalBeforeRelease = asUtcInstant('2025-10-01T00:00:00.000Z');
    const facts = bundle.targets.fundamentalFabric.store().knowableFactsAt(issuer.canonicalEntityId, evalBeforeRelease);
    assert.equal(facts.length, 0);
    const evalAfterRelease = asUtcInstant('2025-11-02T00:00:00.000Z');
    const factsAfter = bundle.targets.fundamentalFabric.store().knowableFactsAt(issuer.canonicalEntityId, evalAfterRelease);
    assert.ok(factsAfter.length > 0);
  });

  it('enforces knowable-at for macro fabric compilation', () => {
    const payload = JSON.parse(readFileSync(join(FIXTURES, 'fred-cpi-vintages.json'), 'utf8'));
    const bundle = createHeliosPublicDataFabricBundle();
    const readings = parseFredObservationsToReadings({
      fredSeriesId: 'CPIAUCSL',
      payload,
      sunreyArrivalTime: asUtcInstant('2026-03-29T12:00:00.000Z'),
    });
    ingestMacroReadings(bundle.targets, readings);
    const febEval = asUtcInstant('2026-02-15T12:00:00.000Z');
    const febPlane = bundle.targets.macroFabric.compileFeaturePlane({ evaluationTime: febEval });
    const febCpi = febPlane.observations.filter((o) => o.metadata.seriesKey === 'cpi');
    assert.equal(febCpi.length, 1);
    assert.equal(febCpi[0]!.revisionSequence, 0);
    assert.ok(isFeatureVisibleAt(febEval, febCpi[0]!.knowableAt));

    const marEval = asUtcInstant('2026-03-29T12:00:00.000Z');
    const marPlane = bundle.targets.macroFabric.compileFeaturePlane({ evaluationTime: marEval });
    const marCpi = marPlane.observations.filter((o) => o.metadata.seriesKey === 'cpi');
    const latest = marCpi.sort((a, b) => b.revisionSequence - a.revisionSequence)[0]!;
    assert.equal(latest.revisionSequence, 1);
    assert.equal(latest.valueMinor, 323_500n);
  });

  it('parses EIA petroleum fixtures with release-time knowableAt', () => {
    const payload = JSON.parse(readFileSync(join(FIXTURES, 'eia-crude-stocks.json'), 'utf8'));
    const readings = parseEiaSeriesToEnergyReadings({
      seriesId: EIA_PETROLEUM_SERIES.crudeStocks,
      payload,
      sunreyArrivalTime: asUtcInstant('2026-09-11T00:00:00.000Z'),
    });
    assert.equal(readings.length, 1);
    assert.equal(readings[0]!.knowableAt, asUtcInstant('2026-09-10T15:30:00.000Z'));
  });

  it('schedules EDGAR pulls every 30 minutes during US market hours only', () => {
    const marketOpen = asUtcInstant('2026-06-02T14:00:00.000Z');
    assert.equal(shouldRunEdgarFilingsPull(marketOpen, null), true);
    const weekend = asUtcInstant('2026-06-06T14:00:00.000Z');
    assert.equal(shouldRunEdgarFilingsPull(weekend, null), false);
  });
});