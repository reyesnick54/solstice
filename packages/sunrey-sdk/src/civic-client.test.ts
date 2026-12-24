import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildCipApiEnvelope } from '@solstice/civic-integrity/api';

import { CivicApiError, createCivicClient, paginateCivic, type CivicFetch } from './civic/index.ts';

function envelope(data: unknown, nextCursor: string | null = null) {
  const body = buildCipApiEnvelope({
    data,
    dataState: 'SIMULATION_FIXTURE',
    networkState: 'simulation',
    asOf: '2026-06-30T00:00:00.000Z' as Parameters<typeof buildCipApiEnvelope>[0]['asOf'],
    mode: 'asKnown',
    provenance: { anchorRefs: [], parameterSetVersions: [] },
    labels: [],
    page: { nextCursor },
  });
  return JSON.stringify(body);
}

function fakeFetch(routes: Record<string, { status?: number; body: string }>, seen: { url: string; headers: Record<string, string> }[]): CivicFetch {
  return async (url, init) => {
    seen.push({ url, headers: init.headers });
    const path = url.replace('https://api.example.test', '');
    const route = routes[path];
    if (!route) {
      return { status: 404, text: async () => JSON.stringify({ error: { code: 'NOT_FOUND', message: path, retryable: false } }) };
    }
    return { status: route.status ?? 200, text: async () => route.body };
  };
}

describe('P9.8 civic SDK client', () => {
  it('verifies every envelope and rejects a tampered one', async () => {
    const good = envelope({ claimId: 'c1' });
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const client = createCivicClient({
      baseUrl: 'https://api.example.test/',
      fetch: fakeFetch(
        {
          '/v1/integrity/claims/c1': { body: good },
          '/v1/integrity/claims/c2': { body: good.replace('"c1"', '"c2"') },
        },
        seen,
      ),
      apiKey: 'dev_key',
    });
    const ok = await client.integrity.claim('c1');
    assert.deepEqual(ok.data, { claimId: 'c1' });
    assert.equal(seen[0]!.headers.authorization, 'Bearer dev_key');
    await assert.rejects(client.integrity.claim('c2'), (e: CivicApiError) => e.body?.code === 'ENVELOPE_INVALID');
    await assert.rejects(client.integrity.claim('missing'), (e: CivicApiError) => e.status === 404 && e.body?.code === 'NOT_FOUND');
  });

  it('paginates with nextCursor and encodes as-of queries', async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const client = createCivicClient({
      baseUrl: 'https://api.example.test',
      fetch: fakeFetch(
        {
          '/v1/integrity/subjects?asOf=2026-06-30T00%3A00%3A00.000Z': { body: envelope({ items: ['a', 'b'] }, 'k2') },
          '/v1/integrity/subjects?asOf=2026-06-30T00%3A00%3A00.000Z&cursor=k2': { body: envelope({ items: ['c'] }) },
        },
        seen,
      ),
    });
    const all: unknown[] = [];
    for await (const item of paginateCivic((cursor) => client.integrity.subjects({ asOf: '2026-06-30T00:00:00.000Z', cursor }))) {
      all.push(item);
    }
    assert.deepEqual(all, ['a', 'b', 'c']);
  });

  it('sends verifier sessions and representative signatures in the documented headers', async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const client = createCivicClient({
      baseUrl: 'https://api.example.test',
      fetch: fakeFetch(
        {
          '/v1/verification/assignments': { body: envelope({ items: [] }) },
          '/v1/integrity/claims/c1/rebuttals': { status: 201, body: envelope({ rebuttalId: 'r1' }) },
        },
        seen,
      ),
      apiKey: 'dev_key',
    });
    await client.verification.assignments('sess_1');
    assert.equal(seen[0]!.headers.authorization, 'VerifierSession sess_1');
    await client.integrity.fileRebuttal('c1', { text: 'reply' }, { subjectId: 's1', keyId: 'k1', signedAt: '2026-06-30T00:00:00.000Z', signatureHex: 'ab' }, 'idem-1');
    assert.equal(seen[1]!.headers['x-civic-signature'], 'ab');
    assert.equal(seen[1]!.headers['idempotency-key'], 'idem-1');
  });
});
