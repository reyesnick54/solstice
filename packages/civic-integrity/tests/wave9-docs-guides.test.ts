import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dispatchCivicHttp } from '../src/api/index.ts';
import { createCivicApiRuntimeReady } from '../src/civic-platform-fixture/runtime.ts';

describe('Wave 9 civic guide fixtures', () => {
  it('as-of reading example', async () => {
    const runtime = await createCivicApiRuntimeReady();
    const deps = Object.freeze({ runtime, environment: 'simulation' as const, deploymentTier: 'development' });
    const res = await dispatchCivicHttp(deps, {
      method: 'GET',
      path: '/api/v1/civic/meta',
      query: { asOf: '2026-05-31T00:00:00.000Z' },
      headers: {},
      body: undefined,
    });
    assert.equal(res.status, 200);
    const a = res.body as { envelopeDigest: string };
    const res2 = await dispatchCivicHttp(deps, {
      method: 'GET',
      path: '/api/v1/civic/meta',
      query: { asOf: '2026-05-31T00:00:00.000Z' },
      headers: {},
      body: undefined,
    });
    assert.equal(a.envelopeDigest, (res2.body as { envelopeDigest: string }).envelopeDigest);
  });
});