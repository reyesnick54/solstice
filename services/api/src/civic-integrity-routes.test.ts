import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createCivicIntegrityRoutes } from './civic-integrity-routes.ts';
import { matchPath } from './http.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

function openApiPathToRoutePath(openApiPath: string): string {
  return openApiPath.replace(/\{([^}]+)\}/g, ':$1');
}

function openApiOperations(file: string): { method: string; path: string; operationId: string }[] {
  const yaml = readFileSync(join(ROOT, file), 'utf8');
  const ops: { method: string; path: string; operationId: string }[] = [];
  let currentPath: string | null = null;
  let currentMethod: string | null = null;
  for (const line of yaml.split(/\r?\n/)) {
    const pathMatch = /^  (\/v1\/integrity\/[^\s:]+):\s*$/.exec(line);
    if (pathMatch) {
      currentPath = openApiPathToRoutePath(pathMatch[1] ?? '');
      currentMethod = null;
      continue;
    }
    const methodMatch = /^    (get|post):\s*$/.exec(line);
    if (methodMatch && currentPath) {
      currentMethod = methodMatch[1]?.toUpperCase() ?? null;
      continue;
    }
    const idMatch = /^      operationId:\s*(\S+)\s*$/.exec(line);
    if (idMatch && currentPath && currentMethod) {
      ops.push({ method: currentMethod, path: currentPath, operationId: idMatch[1] ?? '' });
    }
  }
  return ops;
}

describe('P9.2 civic integrity HTTP routes', () => {
  const routes = createCivicIntegrityRoutes({
    platformEnvironment: 'SIMULATION',
    networkState: 'simulation',
    resolveDeveloperScopes: async () => ['CIVIC_INTEGRITY_EXPORT'],
  });

  it('serves every integrity OpenAPI operation', async () => {
    const specOps = openApiOperations('api/sunrey-integrity-v1.openapi.yaml');
    for (const op of specOps) {
      const routePath = openApiPathToRoutePath(op.path);
      const route = routes.find((row) => row.method === op.method && row.path === routePath);
      assert.ok(route, `${op.method} ${op.path}`);
    }
    for (const route of routes) {
      assert.match(route.path, /^\/v1\/integrity\//);
      const op = specOps.find((row) => row.method === route.method && row.path === route.path);
      assert.ok(op, `missing OpenAPI operation for ${route.method} ${route.path}`);
    }
  });

  it('returns enveloped bootstrap on GET /v1/integrity/bootstrap', async () => {
    const route = routes.find((row) => row.path === '/v1/integrity/bootstrap');
    assert.ok(route);
    const result = await route!.handler({
      ctx: {
        requestId: 'req_bootstrap',
        correlationId: 'corr',
        timestamp: '2026-12-23T00:00:00.000Z',
        environment: 'simulation',
        deploymentTier: 'development',
        apiVersion: 'v1',
        route: '/v1/integrity/bootstrap',
        method: 'GET',
        userId: null,
        sessionId: null,
        deviceId: null,
        jurisdiction: null,
        clientId: null,
        security: { ip: null, userAgent: null, origin: null, forwardedFor: null },
        authorization: { authenticated: false, scheme: 'none', scopes: [] },
      },
      params: {},
      query: {},
      headers: {},
      rawBody: '',
      body: undefined,
    });
    assert.equal(result.status, 200);
    const body = result.body as { schema: string; labels: readonly string[]; envelopeDigest: string };
    assert.equal(body.schema, 'cip.api_envelope.v1');
    assert.ok(body.labels.includes('NOT_A_RANKING'));
    assert.match(body.envelopeDigest, /^[0-9a-f]{64}$/);
  });

  it('rejects export without developer authentication', async () => {
    const route = routes.find((row) => row.path === '/v1/integrity/export');
    assert.ok(route);
    const result = await route!.handler({
      ctx: {
        requestId: 'req_export',
        correlationId: 'corr',
        timestamp: '2026-12-23T00:00:00.000Z',
        environment: 'simulation',
        deploymentTier: 'development',
        apiVersion: 'v1',
        route: '/v1/integrity/export',
        method: 'GET',
        userId: null,
        sessionId: null,
        deviceId: null,
        jurisdiction: null,
        clientId: null,
        security: { ip: null, userAgent: null, origin: null, forwardedFor: null },
        authorization: { authenticated: false, scheme: 'none', scopes: [] },
      },
      params: {},
      query: { asOf: '2026-06-01T00:00:00.000Z' },
      headers: {},
      rawBody: '',
      body: undefined,
    });
    assert.equal(result.status, 401);
    const body = (result.body as { error: { code: string; message: string; retryable: boolean } }).error;
    assert.equal(body.code, 'UNAUTHENTICATED');
    assert.equal(body.message, 'AUTHENTICATION_REQUIRED');
  });

  it('matches integrity paths independently of api prefix', () => {
    assert.ok(matchPath('/v1/integrity/bootstrap', '/v1/integrity/bootstrap'));
    assert.ok(!matchPath('/api/v1/integrity/bootstrap', '/v1/integrity/bootstrap'));
  });

  it('returns enveloped claim dossier on GET /v1/integrity/claims/:id', async () => {
    const route = routes.find((row) => row.path === '/v1/integrity/claims/:id');
    assert.ok(route);
    const result = await route!.handler({
      ctx: {
        requestId: 'req_claim',
        correlationId: 'corr',
        timestamp: '2026-06-02T12:00:00.000Z',
        environment: 'simulation',
        deploymentTier: 'development',
        apiVersion: 'v1',
        route: '/v1/integrity/claims/:id',
        method: 'GET',
        userId: null,
        sessionId: null,
        deviceId: null,
        jurisdiction: null,
        clientId: null,
        security: { ip: null, userAgent: null, origin: null, forwardedFor: null },
        authorization: { authenticated: false, scheme: 'none', scopes: [] },
      },
      params: { id: 'civic.claim.fixture.001' },
      query: { asOf: '2026-06-15T12:00:00.000Z' },
      headers: {},
      rawBody: '',
      body: undefined,
    });
    assert.equal(result.status, 200);
    const body = result.body as {
      schema: string;
      data: { claimId: string; wireFixture: { claimId: string } | null };
    };
    assert.equal(body.schema, 'cip.api_envelope.v1');
    assert.equal(body.data.claimId, 'civic.claim.fixture.001');
    assert.equal(body.data.wireFixture?.claimId, 'civic.claim.fixture.001');
  });
});
describe('P9.7 civic event stream route', () => {
  const routes = createCivicIntegrityRoutes({ platformEnvironment: 'SIMULATION', networkState: 'simulation' });
  const route = routes.find((row) => row.path === '/v1/integrity/events')!;
  const ctx = {
    requestId: 'req_events',
    correlationId: 'corr',
    timestamp: '2026-12-23T00:00:00.000Z',
    environment: 'simulation',
    deploymentTier: 'development',
    apiVersion: 'v1',
    route: '/v1/integrity/events',
    method: 'GET',
    userId: null,
    sessionId: null,
    deviceId: null,
    jurisdiction: null,
    clientId: null,
    security: { ip: null, userAgent: null, origin: null, forwardedFor: null },
    authorization: { authenticated: false, scheme: 'none', scopes: [] },
  } as never;
  const call = (query: Record<string, string>, headers: Record<string, string> = {}) =>
    route.handler({ ctx, params: {}, query, headers, rawBody: '', body: undefined });

  it('streams SSE frames and resumes from Last-Event-ID', async () => {
    const full = await call({});
    assert.equal(full.status, 200);
    assert.match(full.contentType ?? '', /^text\/event-stream/);
    const ids = [...(full.rawBody ?? '').matchAll(/^id: (\d+)$/gm)].map((m) => Number(m[1]));
    assert.ok(ids.length >= 13);
    const resumed = await call({}, { 'last-event-id': '5' });
    const resumedIds = [...(resumed.rawBody ?? '').matchAll(/^id: (\d+)$/gm)].map((m) => Number(m[1]));
    assert.deepEqual(resumedIds, ids.filter((id) => id > 5));
  });

  it('returns JSON replay in one P9.1 envelope and rejects unknown channels', async () => {
    const json = await call({ format: 'json', subscribe: 'civicClaimProposed' });
    const body = json.body as { schema: string; data: { events: { data: { channel: string } }[] } };
    assert.equal(body.schema, 'cip.api_envelope.v1');
    assert.ok(body.data.events.length > 0);
    assert.ok(body.data.events.every((e) => e.data.channel === 'civicClaimProposed'));
    assert.equal((await call({ subscribe: 'nope' })).status, 400);
  });
});
