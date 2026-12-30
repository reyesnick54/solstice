import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIVE_CAPABILITY_REGISTRY } from '@solstice/config';
import { parseExactJson } from './canonical.ts';
import { DATASETS, SOURCES } from './catalog.ts';
import { parseSdmxSeries, parseTime } from './connectors.ts';
import { AWAITING_RIGHTS, PUBLISHER_DATASETS } from './publishers.ts';
import type { ParsedRecord } from './types.ts';

const NOW = Date.UTC(2026, 11, 29, 6);

/** Parses a body the way the pipeline does, with the catalog's own entry. */
function read(datasetId: string, body: string): readonly ParsedRecord[] {
  const dataset = PUBLISHER_DATASETS.find((d) => d.datasetId === datasetId);
  assert.ok(dataset, datasetId);
  return dataset.parse(dataset.format === 'text' ? body : parseExactJson(body), NOW);
}
const brief = (r: ParsedRecord): unknown[] => [r.subject.id, r.observedAt.slice(0, 16), r.value && `${r.value.mantissa}e-${r.value.scale}`];

// Bodies below were returned by the publishers on 29 December 2026, shortened to the fields read.
describe('shared open-data connectors', () => {
  it('reads rows, with exact values and honest times', () => {
    assert.deepEqual(read('dk-power-now', '{"records":[{"Minutes1UTC":"2026-12-29T06:00:00","CO2Emission":9.020000,"SolarPower":2.870000,"OffshoreWindPower":3361.659912,"OnshoreWindPower":2777.260010}]}').map(brief), [
      ['DNK', '2026-12-29T06:00', '287e-2'],
      ['DNK', '2026-12-29T06:00', '3361659912e-6'],
      ['DNK', '2026-12-29T06:00', '277726001e-5'],
      ['DNK', '2026-12-29T06:00', '902e-2'],
    ]);
    assert.deepEqual(read('br-inflation', '[{"data":"01/11/2026","valor":"0.36"}]').map(brief), [['BRA', '2026-11-01T00:00', '36e-2']]);
    assert.deepEqual(read('ua-usd-rate', '[{"r030":840,"rate":44.969,"cc":"USD","exchangedate":"29.12.2026"}]').map(brief), [['UKR', '2026-12-29T00:00', '44969e-3']]);
    assert.deepEqual(read('de-rhine-level', '{"timestamp":"2026-12-29T07:00:00+01:00","value":246.0}').map((r) => r.observedAt), ['2026-12-29T06:00:00.000Z']);
    assert.deepEqual(read('sg-air-quality', '{"data":{"items":[{"timestamp":"2026-12-29T14:00:00+08:00","readings":{"psi_twenty_four_hourly":{"north":26,"south":21,"west":22,"east":22,"central":21}}}]}}').length, 5);
    assert.deepEqual(read('ar-consumer-prices', '{"data":[["2026-10-01",12785.9321]]}').map(brief), [['ARG', '2026-10-01T00:00', '127859321e-4']]);
    assert.deepEqual(read('ca-population', '[{"object":{"vectorDataPoint":[{"refPer":"2026-10-01","value":4.1859936E7}]}}]').map(brief), [['CAN', '2026-10-01T00:00', '41859936e-0']]);
    assert.deepEqual(read('nl-population', '{"value":[{"ID":0,"Perioden":"1950JJ00","TotaleBevolking_1":10026773}]}').map(brief), [['NLD', '1950-01-01T00:00', '10026773e-0']]);
    assert.deepEqual(read('jp-population', '{"GET_STATS":{"STATISTICAL_DATA":{"DATA_INF":{"DATA_OBJ":[{"VALUE":{"@time":"2024CY00","$":"123802000"}}]}}}}').map(brief), [['JPN', '2024-12-31T00:00', '123802000e-0']]);
    assert.deepEqual(read('no-reservoirs', '[{"dato_Id":"2026-12-20","omrType":"EL","omrnr":1,"fyllingsgrad":0.5840458,"fylling_TWh":3.5061812}]').map((r) => r.text), ['EL; 1', 'EL; 1']);
  });

  it('reads nested, numbered and positional fields', () => {
    const river = '{"value":{"timeSeries":[{"sourceInfo":{"siteName":"POTOMAC RIVER","siteCode":[{"value":"01646500"}]},"values":[{"value":[{"value":"55200","dateTime":"2026-12-28T23:50:00.000-05:00"}]}]}]}}';
    assert.deepEqual(read('us-streamflow-potomac', river).map(brief), [['usgs-water:01646500', '2026-12-29T04:50', '55200e-0']]);
    assert.deepEqual(read('us-streamflow-potomac', river.replace('"55200"', '"-999999"')), []);
    assert.deepEqual(read('riyadh-airport-weather', '[{"icaoId":"OERK","reportTime":"2026-12-29T06:00:00.000Z","temp":17,"altim":1020,"name":"Riyadh/King Khaled Intl, RD, SA"}]').map(brief), [
      ['icao:OERK', '2026-12-29T06:00', '17e-0'],
      ['icao:OERK', '2026-12-29T06:00', '1020e-0'],
    ]);
    assert.deepEqual(read('us-sofr', '{"refRates":[{"effectiveDate":"2026-12-24","type":"SOFR","percentRate":4.22,"volumeInBillions":3244}]}').map(brief), [
      ['USA', '2026-12-24T00:00', '422e-2'],
      ['USA', '2026-12-24T00:00', '3244e-0'],
    ]);
    assert.deepEqual(read('se-usd-rate', '{"date":"2026-12-28","value":9.3821}').map(brief), [['SWE', '2026-12-28T00:00', '93821e-4']]);
    assert.deepEqual(read('species-records', '3217456789').map(brief), [['WLD', '2026-12-29T00:00', '3217456789e-0']]);
    assert.deepEqual(read('fireballs', '{"data":[["2026-10-04 03:14:45","5.4","0.18","41.8","S","173.1","W","26.9","13.8"]]}').map(brief), [['earth', '2026-10-04T03:14', '18e-2']]);
  });

  it('never reads a missing value as a number', () => {
    assert.deepEqual(read('us-unemployment', '{"Results":{"series":[{"data":[{"year":"2025","period":"M10","value":"-"},{"year":"2026","period":"M11","value":"4.0"}]}]}}').map(brief), [['USA', '2026-11-30T00:00', '4e-0']]);
    assert.deepEqual(read('riyadh-temperature', '{"properties":{"parameter":{"T2M":{"20261215":18.01,"20261227":-999.0}}}}').map(brief), [['geo:24.7,46.7', '2026-12-15T00:00', '1801e-2']]);
    assert.deepEqual(read('us-weather-new-york', '{"features":[{"properties":{"timestamp":"2026-12-29T05:15:00+00:00","temperature":{"value":null}}}]}'), []);
  });

  it('keeps only the overall group when a table has breakdowns', () => {
    const rows = '[{"age":"overall","sex":"both","ethnicity":"overall","date":"2026-01-01","population":34389.4},{"age":"0-4","sex":"both","ethnicity":"overall","date":"2026-01-01","population":2000}]';
    assert.deepEqual(read('my-population', rows).map(brief), [['MYS', '2026-01-01T00:00', '343894e-1']]);
  });

  it('dates a running total the day it was read', () => {
    assert.deepEqual(read('portal-ireland-datasets', '{"success":true,"result":{"count":23118,"results":[]}}').map(brief), [['portal:ireland', '2026-12-29T00:00', '23118e-0']]);
    assert.deepEqual(read('pubmed-year-total', '{"esearchresult":{"count":"1904157"}}').map(brief), [['WLD', '2026-12-29T00:00', '1904157e-0']]);
    assert.deepEqual(read('openalex-year-total', '{"meta":{"count":21507247},"results":[]}').map(brief), [['WLD', '2026-12-29T00:00', '21507247e-0']]);
    assert.equal(read('hal-fr-year-total', '{"response":{"numFound":166149,"docs":[]}}').length, 1);
    assert.deepEqual(read('us-drug-shortages', '{"results":[{"term":"Current","count":1112}]}').map((r) => r.indicator), ['health.drug_shortages.current']);
    assert.deepEqual(read('portal-ireland-datasets', '{"success":false,"error":{}}'), []);
  });

  it('reads JSON-stat by dimension, not by position', () => {
    const body = '{"id":["geo","time"],"size":[2,2],"value":{"0":5.9,"3":3.1},"dimension":{"geo":{"category":{"index":{"DE":1,"FR":0},"label":{"FR":"France","DE":"Germany"}}},"time":{"category":{"index":{"2026-10":0,"2026-11":1}}}}}';
    assert.deepEqual(read('eu-unemployment', body).map((r) => [r.subject.name, ...brief(r)]), [
      ['France', 'eurostat:FR', '2026-10-31T00:00', '59e-1'],
      ['Germany', 'eurostat:DE', '2026-11-30T00:00', '31e-1'],
    ]);
    const norway = '{"id":["Region","ContentsCode","Tid"],"size":[1,1,1],"value":[5627400],"dimension":{"Region":{"category":{"index":{"0":0},"label":{"0":"The whole country"}}},"ContentsCode":{"category":{"index":{"Personer1":0}}},"Tid":{"category":{"index":{"2026":0}}}}}';
    assert.deepEqual(read('no-population', norway).map(brief), [['ssb:0', '2026-01-01T00:00', '5627400e-0']]);
    assert.throws(() => read('eu-unemployment', '{"error":"busy"}'), /JSON-stat/);
  });

  it('reads SDMX series and FDSN text', () => {
    const sdmx = '{"data":{"dataSets":[{"series":{"0:0:0:0":{"observations":{"0":["9.9549"]}}}}],"structure":{"dimensions":{"observation":[{"values":[{"id":"2026-12-28"}]}]}}}}';
    const spec = { indicator: 'fx.reference.usd_nok', unit: 'NOK per USD', subject: { id: 'NOR', name: 'Norway' }, sourceUrl: 'https://www.norges-bank.no/' };
    assert.deepEqual(parseSdmxSeries(parseExactJson(sdmx), spec).map(brief), [['NOR', '2026-12-28T00:00', '99549e-4']]);
    const quakes = '#EventID|Time|Latitude|Longitude|Depth/km|Author|Catalog|Contributor|ContributorID|MagType|Magnitude|MagAuthor|EventLocationName|EventType\ngfz2026zszl|2026-12-29T04:46:18.68|-14.089|-13.826|10.0|||GFZ|gfz2026zszl|mb|5.05||Southern Mid-Atlantic Ridge|earthquake\nknmi2026zhsm|2026-12-23T02:21:04.9|53.083|6.925|2.0|||KNMI|knmi2026zhsm|ML|2.1||Veendam|controlled explosion\n';
    assert.deepEqual(read('geofon-earthquakes', quakes).map((r) => [r.recordId, r.subject.name, r.unit, ...brief(r)]), [
      ['gfz2026zszl', 'Southern Mid-Atlantic Ridge', 'mb', 'geo:-14.089,-13.826', '2026-12-29T04:46', '505e-2'],
    ]);
    assert.throws(() => read('geofon-earthquakes', '<html>'), /FDSN/);
  });

  it('counts a disaster declaration once, however many counties it covers', () => {
    const row = '{"femaDeclarationString":"DR-4967-NJ","state":"NJ","declarationDate":"2026-12-02T00:00:00.000Z","incidentType":"Coastal Storm"}';
    assert.deepEqual(read('us-disaster-declarations', `{"DisasterDeclarationsSummaries":[${row},${row}]}`).map((r) => [r.recordId, r.text]), [['DR-4967-NJ', 'Coastal Storm']]);
  });

  it('refuses times it cannot place', () => {
    assert.equal(parseTime('2026-12-29T05:15:00', 'iso'), null);
    assert.equal(parseTime('31.02.2026', 'dmy'), null);
    assert.equal(parseTime('2026-13', 'month'), null);
    assert.equal(parseTime('2026', 'date'), null);
  });
});

describe('publisher catalog', () => {
  it('asks city portals for monthly totals and never for rows', () => {
    const city = PUBLISHER_DATASETS.filter((d) => /\/resource\/(?!keg4|r8kw)/.test(d.url(NOW)));
    assert.ok(city.length >= 7);
    for (const dataset of city) {
      const query = new URL(dataset.url(NOW)).searchParams;
      assert.match(query.get('$select') ?? '', /^date_trunc_ym\(\w+\) as p,count\(\*\) as n$/);
      assert.equal(query.get('$group'), 'p');
      assert.match(query.get('$where') ?? '', /< '2026-12-01'$/, 'the unfinished month is left out');
    }
  });

  it('cannot reach a publisher whose reuse terms are unconfirmed', () => {
    const allowed = LIVE_CAPABILITY_REGISTRY.find((c) => c.id === 'world.data.public')!.networkHosts;
    for (const waiting of AWAITING_RIGHTS) {
      assert.ok(!allowed.includes(waiting.host), waiting.host);
      assert.ok(!SOURCES.some((s) => s.host === waiting.host), waiting.host);
    }
    assert.ok(DATASETS.every((d) => allowed.includes(new URL(d.url(NOW)).hostname)));
  });

  it('names a licence with a link for every source', () => {
    for (const source of SOURCES) assert.match(source.licenseUrl, /^https:\/\//, source.id);
    assert.equal(new Set(SOURCES.map((s) => s.id)).size, SOURCES.length);
  });
});
