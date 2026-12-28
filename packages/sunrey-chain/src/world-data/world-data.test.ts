import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildMerkleTree,
  canonicalJson,
  leafHash,
  merkleProof,
  parseExactJson,
  toExactDecimal,
  verifyProof,
} from './canonical.ts';
import { DATASETS, SOURCES, sourceOf } from './catalog.ts';
import { WorldDataLiveTransport } from './live-transport.ts';
import {
  parseCarbonIntensity,
  parseContractsFinder,
  parseElexonGeneration,
  parseEonetEvents,
  parseFederalRegister,
  parseTreasuryDebt,
  parseUsaSpendingAgencies,
  parseUsgsEarthquakes,
  parseWorldBank,
} from './parsers.ts';
import { WorldDataPipeline, type AnchorPort } from './pipeline.ts';
import { WorldDataStore } from './store.ts';
import type { Dataset, ParsedRecord } from './types.ts';
import { LIVE_CAPABILITY_REGISTRY } from '../../../config/src/live-capabilities.ts';

/** Trimmed copies of real responses captured on 2026-12-27. */
const WORLD_BANK =
  '[{"page":1,"pages":1,"per_page":2,"total":2,"sourceid":"3"},[{"indicator":{"id":"GOV_WGI_CC.SE","value":"x"},"country":{"id":"US","value":"United States"},"countryiso3code":"USA","date":"2025","value":0.1725569,"unit":"","obs_status":"","decimal":1},{"indicator":{"id":"GOV_WGI_CC.SE","value":"x"},"country":{"id":"","value":"Anguilla"},"countryiso3code":"","date":"2025","value":null,"unit":"","obs_status":"","decimal":1}]]';
const CONTRACT =
  '{"releases":[{"ocid":"ocds-b5fd17-x","date":"2026-12-24T17:50:03Z","tender":{"classification":{"description":"Postal services"}},"parties":[{"name":"Watford Borough Council","contactPoint":{"email":"someone@example.org","telephone":"+440000"},"roles":["buyer"]},{"name":"Jane Private Person","roles":["supplier"]}],"buyer":{"id":"GB-CFS-337928","name":"Watford Borough Council"},"awards":[{"id":"ocds-b5fd17-x-1","value":{"amount":362664.48,"currency":"GBP"},"suppliers":[{"name":"Jane Private Person"}]}]}]}';

const parse = (parser: (body: unknown) => readonly ParsedRecord[], text: string): readonly ParsedRecord[] => parser(parseExactJson(text));

describe('exact decimals', () => {
  it('keeps the digits the publisher sent', () => {
    const body = parseExactJson('{"a":40833934536082.87,"b":1.10,"c":9.335470643315661e-07,"d":-1024,"e":1e3}') as Record<string, unknown>;
    assert.deepEqual(toExactDecimal(body['a']), { mantissa: '4083393453608287', scale: 2 });
    assert.deepEqual(toExactDecimal(body['b']), { mantissa: '11', scale: 1 });
    assert.deepEqual(toExactDecimal(body['c']), { mantissa: '9335470643315661', scale: 22 });
    assert.deepEqual(toExactDecimal(body['d']), { mantissa: '-1024', scale: 0 });
    assert.deepEqual(toExactDecimal(body['e']), { mantissa: '1000', scale: 0 });
    assert.deepEqual(toExactDecimal('0.000'), { mantissa: '0', scale: 0 });
    for (const bad of [null, '', 'NaN', '1,000', 12, '0x10']) assert.equal(toExactDecimal(bad), null);
  });
});

describe('merkle batches', () => {
  const records = Array.from({ length: 11 }, (_, i) => canonicalJson({ n: String(i) }));
  it('proves every record at every size, and nothing else', () => {
    for (let size = 1; size <= records.length; size += 1) {
      const batch = records.slice(0, size);
      const tree = buildMerkleTree(batch.map(leafHash));
      batch.forEach((record, index) => {
        const proof = merkleProof(tree, index);
        assert.equal(verifyProof(record, proof, tree.root), true, `size ${size} index ${index}`);
        assert.equal(verifyProof(`${record} `, proof, tree.root), false);
      });
    }
  });
});

describe('publisher formats', () => {
  it('reads World Bank series and skips missing values', () => {
    const rows = parseWorldBank(parseExactJson(WORLD_BANK), 'GOV_WGI_CC.SE', 'units');
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.recordId, 'GOV_WGI_CC.SE/USA/2025');
    assert.deepEqual(rows[0]!.value, { mantissa: '1725569', scale: 7 });
  });

  it('reads the event feeds', () => {
    const [quake] = parse(
      parseUsgsEarthquakes,
      '{"features":[{"id":"us7000u8rs","properties":{"mag":5.4,"place":"124 km WNW of Ambon, Indonesia","time":1798344188377,"url":"https://evil.example/x","status":"reviewed","magType":"mb"},"geometry":{"coordinates":[127.2231,-3.1129,10]}}]}',
    );
    assert.equal(quake!.observedAt, '2026-12-27T04:03:08.377Z');
    assert.equal(quake!.subject.id, 'geo:-3.1129,127.2231');
    assert.equal(quake!.sourceUrl, 'https://earthquake.usgs.gov/', 'a link to another host is replaced');

    const [storm] = parse(
      parseEonetEvents,
      '{"events":[{"id":"EONET_27376","title":"Tropical Cyclone 08P","link":"https://eonet.gsfc.nasa.gov/api/v3/events/EONET_27376","closed":null,"categories":[{"id":"severeStorms"}],"geometry":[{"magnitudeValue":65.00,"magnitudeUnit":"kts","date":"2026-12-23T18:00:00Z","type":"Point","coordinates":[-149,-13.6]},{"magnitudeValue":35.00,"magnitudeUnit":"kts","date":"2026-12-25T06:00:00Z","type":"Point","coordinates":[-148.9,-15.3]}]}]}',
    );
    assert.equal(storm!.observedAt, '2026-12-25T06:00:00.000Z', 'the latest position wins');
    assert.equal(storm!.indicator, 'natural_event.severeStorms');
  });

  it('reads the grid feeds, including negative flows', () => {
    const grid = parse(
      parseElexonGeneration,
      '[{"startTime":"2026-12-26T07:30:00Z","settlementPeriod":16,"data":[{"fuelType":"WIND","generation":15880},{"fuelType":"PS","generation":-156}]}]',
    );
    assert.deepEqual(grid.map((g) => g.value?.mantissa), ['15880', '-156']);
    const [carbon] = parse(
      parseCarbonIntensity,
      '{"data":[{"from":"2026-12-27T06:30Z","to":"2026-12-27T07:00Z","intensity":{"forecast":39,"actual":38,"index":"low"}},{"from":"2026-12-27T07:00Z","intensity":{"forecast":39,"actual":null}}]}',
    );
    assert.equal(carbon!.value?.mantissa, '38');
  });

  it('reads public finance and public records', () => {
    const debt = parse(
      parseTreasuryDebt,
      '{"data":[{"record_date":"2026-12-23","debt_held_public_amt":"33053726903343.55","intragov_hold_amt":"7780207632739.32","tot_pub_debt_out_amt":"40833934536082.87"}]}',
    );
    assert.equal(debt.length, 3);
    const agency = parse(
      parseUsaSpendingAgencies,
      '{"results":[{"toptier_code":"310","agency_name":"Access Board","active_fy":"2026","active_fq":"4","outlay_amount":11479245.99,"obligated_amount":9669384.32,"budget_authority_amount":13203111.6}]}',
    );
    assert.equal(agency[0]!.observedAt, '2026-09-30T00:00:00.000Z', 'US fiscal Q4 ends in September');
    const [notice] = parse(
      parseFederalRegister,
      '{"results":[{"document_number":"2026-26380","title":"Promoting\\u202e Solutions","type":"Proposed Rule","publication_date":"2026-12-28","agency_names":["Federal Communications Commission"],"html_url":"https://www.federalregister.gov/documents/x"}]}',
    );
    assert.equal(notice!.indicator, 'public_record.proposed_rule');
    assert.equal(notice!.text, 'Promoting Solutions', 'direction-override characters are stripped');
  });

  it('never stores a supplier, contact or address', () => {
    const rows = parse(parseContractsFinder, CONTRACT);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.subject.name, 'Watford Borough Council');
    assert.doesNotMatch(JSON.stringify(rows), /Jane|example\.org|\+44/);
  });

  it('fails loudly when a publisher changes shape', () => {
    for (const parser of [parseUsgsEarthquakes, parseEonetEvents, parseElexonGeneration, parseTreasuryDebt]) {
      assert.throws(() => parser({ message: 'moved' }), /unexpected response shape/);
    }
  });
});

describe('catalog', () => {
  const capability = LIVE_CAPABILITY_REGISTRY.find((c) => c.id === 'world.data.public')!;
  it('covers all three coins, with unique datasets on declared hosts and stated terms', () => {
    assert.deepEqual([...new Set(DATASETS.map((d) => d.coinDomain))].sort(), ['MOONREY_COIN', 'SKYREY_COIN', 'SUNREY_COIN']);
    assert.equal(new Set(DATASETS.map((d) => d.datasetId)).size, DATASETS.length);
    for (const dataset of DATASETS) {
      const source = sourceOf(dataset);
      const url = new URL(dataset.url(Date.UTC(2026, 11, 27)));
      assert.equal(url.protocol, 'https:');
      assert.equal(url.hostname, source.host);
      assert.ok(capability.networkHosts.includes(url.hostname), url.hostname);
      assert.ok(source.attribution.length > 0 && source.caveat.length > 0);
    }
    assert.deepEqual([...new Set(SOURCES.map((s) => s.host))].sort(), [...capability.networkHosts].sort());
  });

  it('pairs every governance estimate with its standard error', () => {
    const wgi = DATASETS.filter((d) => d.sourceId === 'world-bank-wgi').map((d) => d.datasetId);
    for (const id of wgi.filter((d) => d.endsWith('.EST'))) assert.ok(wgi.includes(id.replace('.EST', '.SE')), id);
  });
});

describe('live transport', () => {
  const active = {
    SUNREY_LIVE_CAPABILITIES: 'world.data.public',
    SUNREY_LIVE_AUTHORIZED_BY: 'unit-test',
    SUNREY_BUILD_BRANCH: 'main',
    SUNREY_BUILD_COMMIT: 'a'.repeat(40),
  };
  it('is off unless the deployment turns it on', () => {
    assert.throws(() => new WorldDataLiveTransport({ env: {} }), /not active/);
  });
  it('reaches declared hosts only, over https, without following redirects', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const transport = new WorldDataLiveTransport({
      env: active,
      fetchFn: async (url, init) => {
        calls.push({ url, init });
        return new Response('{"ok":true}');
      },
    });
    await assert.rejects(transport.getText('https://example.org/'), /allowlist/);
    await assert.rejects(transport.getText('http://api.worldbank.org/'), /allowlist/);
    await assert.rejects(transport.getText('https://api.worldbank.org.evil.example/'), /allowlist/);
    assert.equal(await transport.getText('https://api.worldbank.org/v2/x'), '{"ok":true}');
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.init.redirect, 'error');
  });
});

const dataset: Dataset = {
  sourceId: 'usgs-earthquakes',
  datasetId: 'unit-test',
  coinDomain: 'MOONREY_COIN',
  title: 'Unit test',
  refreshMs: 1_000,
  url: () => 'https://earthquake.usgs.gov/',
  parse: (body) => body as readonly ParsedRecord[],
};

const record = (id: string, mantissa: string): ParsedRecord => ({
  recordId: id,
  subject: { id: 'GBR', name: 'Great Britain' },
  indicator: 'test',
  observedAt: '2026-12-27T00:00:00.000Z',
  value: { mantissa, scale: 0 },
  unit: null,
  text: null,
  sourceUrl: 'https://earthquake.usgs.gov/',
});

describe('store', () => {
  it('keeps every version of a revised figure and proves each one', () => {
    const store = new WorldDataStore(':memory:');
    const [first] = store.ingest(dataset, 'L', [record('a', '1'), record('b', '2'), record('a', '9')], 1_000);
    assert.equal(first!.leafCount, 2, 'a repeated id in one response counts once');
    assert.equal(store.ingest(dataset, 'L', [record('a', '1'), record('b', '2')], 2_000).length, 0, 'unchanged data is not stored again');

    const [second] = store.ingest(dataset, 'L', [record('a', '5'), record('b', '2')], 3_000);
    assert.equal(second!.leafCount, 1);
    const { items } = store.observations({ limit: 10 });
    assert.equal(items.length, 3);
    assert.equal(items[0]!.observation.revision, 2);
    assert.notEqual(items[0]!.observation.supersedes, null);
    for (const item of items) {
      const proof = store.proof(item.id)!;
      assert.equal(verifyProof(proof.canonical, proof.path, proof.merkleRoot), true);
    }
    store.close();
  });

  it('pages without gaps or repeats', () => {
    const store = new WorldDataStore(':memory:');
    store.ingest(dataset, 'L', Array.from({ length: 23 }, (_, i) => record(`r${i}`, String(i))), 1_000);
    const seen: string[] = [];
    let before: number | undefined;
    do {
      const page = store.observations({ limit: 5, before });
      seen.push(...page.items.map((i) => i.id));
      before = page.next ?? undefined;
    } while (before !== undefined);
    assert.equal(seen.length, 23);
    assert.equal(new Set(seen).size, 23);
    store.close();
  });
});

describe('pipeline', () => {
  it('collects on schedule, backs off on failure, and anchors in order', async () => {
    const store = new WorldDataStore(':memory:');
    let clock = 10_000_000;
    let answer: () => string = () => {
      throw new Error('publisher answered 503');
    };
    let height = 0;
    const anchored: string[] = [];
    const chain: AnchorPort = {
      anchor: async (batch) => {
        anchored.push(batch.merkleRoot);
        height += 1;
        return { batchId: `b${height}`, txId: `t${height}`, height };
      },
    };
    const pipeline = new WorldDataPipeline({
      store,
      chain,
      datasets: [dataset],
      now: () => clock,
      transport: { getText: async () => answer() },
    });
    assert.equal(await pipeline.collectOnce(), true);
    assert.match(store.statuses()[0]!.lastError ?? '', /503/);
    assert.equal(await pipeline.collectOnce(), false, 'waits before retrying');

    clock += 60_000;
    const line = (mantissa: string): string => JSON.stringify([record('a', mantissa)]);
    answer = () => line('1');
    assert.equal(await pipeline.collectOnce(), true);
    assert.equal(store.statuses()[0]!.lastError, null);
    clock += 1_000;
    answer = () => line('2');
    await pipeline.collectOnce();

    const roots = [store.nextUnanchored()!.merkleRoot];
    assert.equal(await pipeline.anchorOnce(), true);
    roots.push(store.nextUnanchored()!.merkleRoot);
    assert.equal(await pipeline.anchorOnce(), true);
    assert.equal(await pipeline.anchorOnce(), false);
    assert.deepEqual(anchored, roots);
    assert.deepEqual(store.backlog(), { batches: 0, observations: 0 });
    store.close();
  });
});
