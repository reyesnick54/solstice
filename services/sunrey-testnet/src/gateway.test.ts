import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';

import { DATASETS, WorldDataStore } from '@solstice/sunrey-chain/world-data';
import { createGateway } from './gateway.ts';

const ORIGIN = 'https://dashboard.sunrey.xyz';

describe('public testnet API', () => {
  const store = new WorldDataStore(':memory:');
  const forwarded: string[] = [];
  let summary: Record<string, unknown> = { height: 7, advancing: true, halted: null };
  let clock = 1_000_000;
  const server = createGateway({
    store,
    allowedOrigins: [ORIGIN],
    collecting: () => true,
    now: () => clock,
    chain: {
      read: async (path) => {
        forwarded.push(path);
        return { status: 200, body: path.startsWith('/v1/summary') ? summary : { ok: true } };
      },
    },
  });
  let base = '';
  const get = (path: string, init: RequestInit = {}): Promise<Response> => fetch(`${base}${path}`, init);

  before(async () => {
    const dataset = DATASETS[0]!;
    store.ingest(
      dataset,
      'CC-BY-4.0',
      [
        {
          recordId: 'x',
          subject: { id: 'ATG', name: 'Antigua and Barbuda' },
          indicator: dataset.datasetId,
          observedAt: '2025-12-31T00:00:00.000Z',
          value: { mantissa: '93772', scale: 0 },
          unit: 'people',
          text: null,
          sourceUrl: 'https://data.worldbank.org/',
        },
      ],
      clock,
    );
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(() => {
    server.close();
    store.close();
  });

  it('is read-only', async () => {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) assert.equal((await get('/v1/summary', { method })).status, 405);
    for (const path of ['/tx', '/produce', '/status', '/evidence', '/v1/unknown', '/v1/../tx', '/constructor']) {
      assert.equal((await get(path)).status, 404, path);
    }
    assert.ok(forwarded.every((path) => path.startsWith('/v1/')));
  });

  it('forwards only known, well-formed parameters', async () => {
    forwarded.length = 0;
    assert.equal((await get('/v1/block?height=5&debug=1')).status, 200);
    assert.deepEqual(forwarded, ['/v1/block?height=5']);
    for (const path of ['/v1/block?height=5%20HTTP/1.1', '/v1/tx?id=zz', '/v1/account?id=../x', '/v1/observations?coin=BTC']) {
      assert.equal((await get(path)).status, 400, path);
    }
    assert.equal(forwarded.length, 1);
  });

  it('answers browsers from SunRey origins only', async () => {
    const ours = await get('/v1/summary', { headers: { Origin: ORIGIN } });
    assert.equal(ours.headers.get('access-control-allow-origin'), ORIGIN);
    const other = await get('/v1/summary', { headers: { Origin: 'https://evil.example' } });
    assert.equal(other.headers.get('access-control-allow-origin'), null);
  });

  it('serves observations with a proof', async () => {
    const page = (await (await get('/v1/observations?subject=ATG')).json()) as { items: { id: string; anchored: boolean }[] };
    assert.equal(page.items.length, 1);
    assert.equal(page.items[0]!.anchored, false);
    const proof = (await (await get(`/v1/proof?id=${page.items[0]!.id}`)).json()) as { merkleRoot: string; height: number | null };
    assert.equal(proof.height, null);
    assert.equal(proof.merkleRoot, page.items[0]!.id, 'a batch of one is its own root');
    assert.equal((await get(`/v1/proof?id=${'0'.repeat(64)}`)).status, 404);
  });

  it('shows one newest record per dataset, preferring the world total', async () => {
    const dataset = DATASETS[0]!;
    const record = (subject: string, year: string) => ({
      recordId: `${subject}/${year}`,
      subject: { id: subject, name: subject },
      indicator: dataset.datasetId,
      observedAt: `${year}-12-31T00:00:00.000Z`,
      value: { mantissa: '1', scale: 0 },
      unit: 'people',
      text: null,
      sourceUrl: 'https://data.worldbank.org/',
    });
    const read = async (): Promise<string[]> =>
      ((await (await get(`/v1/latest?coin=${dataset.coinDomain}`)).json()) as { items: { observation: { recordId: string } }[] }).items.map(
        (item) => item.observation.recordId,
      );
    store.ingest(dataset, 'CC-BY-4.0', [record('BHR', '2026')], clock);
    assert.deepEqual(await read(), ['BHR/2026']);
    store.ingest(dataset, 'CC-BY-4.0', [record('WLD', '2023'), record('WLD', '2024')], clock);
    assert.deepEqual(await read(), ['WLD/2024']);
    assert.equal((await get('/v1/latest')).status, 400);
  });

  it('limits a client that floods it, and trusts only the proxy-written address', async () => {
    clock += 60_000;
    const statuses: number[] = [];
    for (let i = 0; i < 125; i += 1) {
      statuses.push((await get('/v1/sources', { headers: { 'X-Forwarded-For': `10.0.0.${i}, 203.0.113.9` } })).status);
    }
    assert.equal(statuses.filter((s) => s === 429).length, 5);
    assert.equal((await get('/v1/sources', { headers: { 'X-Forwarded-For': '203.0.113.10' } })).status, 200);
  });

  it('reports unhealthy when the chain halts or stops advancing', async () => {
    clock += 60_000;
    assert.equal((await get('/health')).status, 200);
    summary = { height: 7, advancing: false, halted: null };
    clock += 60_000;
    assert.equal((await get('/health')).status, 200, 'a short pause is not an outage');
    clock += 10 * 60_000;
    assert.equal((await get('/health')).status, 503);
    summary = { height: 7, advancing: true, halted: 'boom' };
    clock += 60_000;
    assert.equal((await get('/health')).status, 503);
  });
});
