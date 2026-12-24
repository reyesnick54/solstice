import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { verifyEnvelope, verifyInclusion } from '@solstice/civic-integrity/verifiers';

import { createFixtureCivicReader, findMeasureKeys, handleCivicExplorerRequest, type CivicExplorerReader } from './civic.ts';
import { EXPLORER_SECURITY_HEADERS } from './server.ts';

const WEB = join(import.meta.dirname, '..', '..', '..', 'apps', 'explorer');
const VECTORS = join(import.meta.dirname, '..', '..', '..', 'api', 'sunrey-civic-verifier-vectors-v1.json');
const reader = createFixtureCivicReader();
const get = (path: string, query: Record<string, string> = {}, production = false) =>
  handleCivicExplorerRequest({ method: 'GET', path, query }, reader, { production });
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)));

describe('P9.9 civic explorer section', () => {
  it('serves an alphabetical institution directory with no measure fields', async () => {
    const res = await get('/v1/civic/subjects');
    assert.equal(res.status, 200);
    const data = (res.body as { data: { subjects: { subjectNodeId: string }[] } }).data;
    assert.ok(data.subjects.length > 0);
    assert.deepEqual(findMeasureKeys(data), []);
    assert.equal(verifyEnvelope(plain(res.body)).ok, true);
  });

  it('refuses to serve a directory that carries measure fields (I4)', async () => {
    const leaky: CivicExplorerReader = { ...reader, subjects: async () => ({ data: { subjects: [{ subjectNodeId: 'a', c2gScore: 1 }] } }) };
    const res = await handleCivicExplorerRequest({ method: 'GET', path: '/v1/civic/subjects', query: {} }, leaky, { production: false });
    assert.equal(res.status, 500);
  });

  it('claim, gate and rebuttal pages pass envelopes through unchanged so the browser can verify them', async () => {
    const caps = (await get('/v1/civic/capabilities')).body as { defaultClaimId: string; measurePages: boolean };
    assert.equal(caps.measurePages, false);
    for (const suffix of ['', '/gate', '/rebuttals']) {
      const res = await get(`/v1/civic/claims/${encodeURIComponent(caps.defaultClaimId)}${suffix}`);
      assert.equal(res.status, 200, suffix);
      assert.equal(verifyEnvelope(plain(res.body)).ok, true, suffix);
    }
  });

  it('inclusion checker returns a proof that verifies against an anchored root', async () => {
    const anchors = (await get('/v1/civic/anchors')).body as { anchoredRoots: string[] };
    const root = anchors.anchoredRoots[0]!;
    const batch = (await get(`/v1/civic/evidence-batches/${root}`)).body as { data: { leaves: string[] } };
    const leaf = batch.data.leaves[0]!;
    const res = await get(`/v1/civic/evidence-batches/${root}`, { leaf });
    const data = (res.body as { data: { batchRoot: string; leafCount: number; inclusionProof: { leafDigest: string; leafIndex: number; siblings: string[] } } }).data;
    assert.equal(verifyInclusion({ ...data.inclusionProof, leafCount: data.leafCount }, data.batchRoot, new Set(anchors.anchoredRoots)).ok, true);
    assert.equal((await get(`/v1/civic/evidence-batches/${root}`, { leaf: '<script>' })).status, 400);
    assert.equal((await get('/v1/civic/evidence-batches/not-hex')).status, 404);
  });

  it('has no measure pages in any build and hides board/lens pages in production builds', async () => {
    for (const path of ['/v1/civic/measures', '/v1/civic/subjects/x/measures', '/v1/civic/coverage/x/y', '/v1/civic/traces/abc']) {
      assert.equal((await get(path)).status, 404, path);
    }
    assert.equal((await get('/v1/civic/lenses')).status, 200);
    assert.equal((await get('/v1/civic/lenses', {}, true)).status, 404);
    assert.equal((await get('/v1/civic/board-decisions', {}, true)).status, 404);
    const caps = (await get('/v1/civic/capabilities', {}, true)).body as { pages: string[] };
    assert.equal(caps.pages.includes('board'), false);
    assert.equal((await handleCivicExplorerRequest({ method: 'POST', path: '/v1/civic/subjects', query: {} }, reader, { production: false })).status, 405);
  });

  it('epoch page shows only verification epoch channels', async () => {
    const body = (await get('/v1/civic/epochs')).body as { events: { data: { channel: string } }[] };
    assert.ok(body.events.length > 0);
    assert.ok(body.events.every((e) => e.data.channel.startsWith('verificationEpoch')));
  });

  it('ships a strict CSP and pages that escape text and use no inline code', () => {
    const csp = EXPLORER_SECURITY_HEADERS['content-security-policy']!;
    assert.match(csp, /default-src 'none'/);
    assert.match(csp, /script-src 'self'/);
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
    assert.match(csp, /frame-ancestors 'none'/);
    const html = readFileSync(join(WEB, 'index.html'), 'utf8');
    const civic = readFileSync(join(WEB, 'civic.js'), 'utf8');
    assert.match(html, /<script type="module" src="\/civic.js"><\/script>/);
    assert.doesNotMatch(html + civic, /style=|onclick=|<script>|eval\(/);
    assert.match(civic, /function esc\(/);
    assert.doesNotMatch(civic, /\.(score|rank|percentile)|measures\//i);
  });
});

describe('P9.9 browser verifier (apps/explorer/civic-verify.js)', () => {
  it('agrees with the shared TypeScript/Rust vectors', async () => {
    const mod = (await import(join(WEB, 'civic-verify.js'))) as {
      verifyInclusion: (p: unknown, root: string) => Promise<{ ok: boolean }>;
      verifyEnvelope: (b: unknown) => Promise<{ ok: boolean }>;
    };
    const vectors = JSON.parse(readFileSync(VECTORS, 'utf8')) as {
      inclusion: { root: string; valid: boolean }[];
      envelopes: { envelope: unknown; valid: boolean }[];
    };
    for (const v of vectors.inclusion) {
      assert.equal((await mod.verifyInclusion(v, v.root)).ok, v.valid);
    }
    for (const v of vectors.envelopes) {
      assert.equal((await mod.verifyEnvelope(v.envelope)).ok, v.valid);
    }
  });
});
