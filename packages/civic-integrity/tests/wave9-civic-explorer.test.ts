import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dispatchCivicHttp, CIVIC_API_DEFAULT_AS_OF } from '../src/api/index.ts';
import { createCivicApiRuntimeReady } from '../src/civic-platform-fixture/runtime.ts';
import { WAVE8_FIXTURE_SUBJECT } from '../src/measures/fixtures-wave8.ts';

describe('Wave 9 civic explorer read surface', () => {
  it('serves meta, subjects, and measures for explorer fixtures', async () => {
    const runtime = await createCivicApiRuntimeReady();
    const deps = Object.freeze({ runtime, environment: 'simulation' as const, deploymentTier: 'development' });

    const meta = await dispatchCivicHttp(deps, {
      method: 'GET',
      path: '/api/v1/civic/meta',
      query: {},
      headers: {},
      body: undefined,
    });
    assert.equal(meta.status, 200);
    assert.ok(meta.body && typeof meta.body === 'object' && 'envelopeDigest' in (meta.body as object));

    const subjects = await dispatchCivicHttp(deps, {
      method: 'GET',
      path: '/api/v1/civic/subjects',
      query: { asOf: CIVIC_API_DEFAULT_AS_OF },
      headers: {},
      body: undefined,
    });
    assert.equal(subjects.status, 200);

    const measures = await dispatchCivicHttp(deps, {
      method: 'GET',
      path: `/api/v1/civic/subjects/${WAVE8_FIXTURE_SUBJECT}/measures`,
      query: { asOf: CIVIC_API_DEFAULT_AS_OF },
      headers: { 'x-sunrey-developer-key': 'civic-paid' },
      body: undefined,
    });
    assert.equal(measures.status, 200);
  });
});