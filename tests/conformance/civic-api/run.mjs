#!/usr/bin/env node
/**
 * P9.10 civic API conformance. Exercises the routes that services/api actually mounts (in process,
 * no sockets) and the SkyRey chain read dispatcher against the published specs:
 *
 *   api/sunrey-integrity-v1.openapi.yaml, api/sunrey-verification-v1.openapi.yaml,
 *   api/sunrey-civic-events-v1.asyncapi.yaml, /v1/skyrey/* in api/sunrey-chain-v1.openapi.yaml
 *
 * A run passes only if every check passes: spec ↔ route coverage both ways; every 2xx Integrity and
 * Verification body is a cip.api_envelope.v1 whose digest recomputes; every error uses the closed P9.1
 * error shape; I1 (no money fields on measure responses), I3 (no identity-linkage fields anywhere),
 * I4 (ranking queries refused, NOT_A_RANKING on measure responses); PUBLICATION_DISABLED for measure
 * routes outside simulation/sandbox; events verify and use only AsyncAPI channels.
 * Exit code 1 on any failure. Writes tests/conformance/civic-api/latest-report.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parse as parseYaml } from 'yaml';

import { assertI3Clean, dispatchSkyreyChainHttp, scanPublicCivicJson, I4_FORBIDDEN_QUERY_PARAMS } from '@solstice/civic-integrity/api';
import { loadIntegrityFixtureCatalog } from '@solstice/civic-integrity/integrity-read';
import { verifyEnvelope } from '@solstice/civic-integrity/verifiers';

import { createCivicIntegrityRoutes } from '../../../services/api/src/civic-integrity-routes.ts';
import { createCivicVerificationRoutes } from '../../../services/api/src/civic-verification-routes.ts';
import { matchPath } from '../../../services/api/src/http.ts';
import { WAVE8_FIXTURE_DOMAIN, WAVE8_FIXTURE_SUBJECT } from '../../../packages/civic-integrity/src/measures/index.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const AS_OF = '2026-06-30T00:00:00.000Z';
const ERROR_CODES = new Set([
  'NOT_FOUND', 'INVALID_REQUEST', 'UNAUTHENTICATED', 'FORBIDDEN_SCOPE', 'RATE_LIMITED',
  'PUBLICATION_DISABLED', 'LICENSE_REQUIRED', 'CONFLICT', 'NOT_ANCHORED_YET',
]);
const MONEY_KEY = /amountMinor|reward|voucher|payout|balance|wallet|price|quantity/i;

const checks = [];
function check(id, ok, detail = '') {
  checks.push({ id, ok: Boolean(ok), ...(detail ? { detail } : {}) });
}

function specOps(rel, prefix) {
  const spec = parseYaml(readFileSync(join(ROOT, rel), 'utf8'));
  const ops = [];
  for (const [path, item] of Object.entries(spec.paths ?? {})) {
    if (!path.startsWith(prefix)) continue;
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      if (item[method]) ops.push({ method: method.toUpperCase(), path, operationId: item[method].operationId });
    }
  }
  return ops;
}

const plain = (v) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x)));

function ctx(route, method) {
  return {
    requestId: 'conformance', correlationId: 'conformance', timestamp: AS_OF, environment: 'simulation',
    deploymentTier: 'development', apiVersion: 'v1', route, method, userId: null, sessionId: null, deviceId: null,
    jurisdiction: null, clientId: null, security: { ip: null, userAgent: null, origin: null, forwardedFor: null },
    authorization: { authenticated: false, scheme: 'none', scopes: [] },
  };
}

async function call(routes, method, path, { query = {}, headers = {}, body } = {}) {
  for (const route of routes) {
    if (route.method !== method) continue;
    const match = matchPath(route.path, path);
    if (!match) continue;
    const rawBody = body === undefined ? '' : JSON.stringify(body);
    const result = await route.handler({ ctx: ctx(route.path, method), params: match.params, query, headers, rawBody, body });
    return { routed: true, ...result };
  }
  return { routed: false, status: 404, body: null };
}

function checkErrorShape(id, body) {
  const err = body?.error;
  check(`${id}: error shape`, err && ERROR_CODES.has(err.code) && typeof err.message === 'string' && typeof err.retryable === 'boolean',
    JSON.stringify(err ?? body).slice(0, 160));
}

function checkI3(id, body) {
  let failure = '';
  try {
    scanPublicCivicJson(plain(body));
    assertI3Clean(plain(body));
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  }
  check(`${id}: I3 no identity linkage`, failure === '', failure.slice(0, 200));
}

// ── Fixture identifiers ───────────────────────────────────────────────────────────────────────────
const catalog = await loadIntegrityFixtureCatalog();
const batch = catalog.claimPipeline.evidence.anchoredBatches[0];
const nodes = [...catalog.claimPipeline.evidence.graph.nodes.nodes.values()];
const evidenceNode = nodes.find((n) => n.kind === 'EVIDENCE' && n.nodeId.startsWith('civic.evidence.'));
const snapshotIds = evidenceNode ? [`civic.snap.${evidenceNode.nodeId.slice('civic.evidence.'.length).split('.')[0]}`] : [];
/** The right-of-reply service keeps its own simulation store (seeded claim below). */
const RIGHT_OF_REPLY_CLAIM = 'civic.claim.api.fixture.001';
const fixtures = {
  id: undefined, // per-path below
  claimId: catalog.wireGateClaimId,
  root: batch.batchRoot,
  subjectId: WAVE8_FIXTURE_SUBJECT,
  domainId: WAVE8_FIXTURE_DOMAIN,
  epoch: 'epoch:v:wave9:1',
};
const idFor = {
  '/v1/integrity/subjects/{id}': nodes.find((n) => n.kind === 'SUBJECT')?.nodeId,
  '/v1/integrity/sources/{id}': catalog.sources[0]?.sourceId,
  '/v1/integrity/snapshots/{id}': snapshotIds[0],
  '/v1/integrity/graph/nodes/{id}': nodes[0]?.nodeId,
  '/v1/integrity/commitments/{id}': nodes.find((n) => n.kind === 'COMMITMENT')?.nodeId,
  '/v1/integrity/claims/{id}': catalog.wireGateClaimId,
};

const integrityRoutes = createCivicIntegrityRoutes({ platformEnvironment: 'SIMULATION', networkState: 'simulation' });
const productionRoutes = createCivicIntegrityRoutes({ platformEnvironment: 'PRODUCTION', networkState: 'live' });
const verificationRoutes = createCivicVerificationRoutes();

// ── 1. Coverage both ways ─────────────────────────────────────────────────────────────────────────
const toRoute = (p) => p.replace(/\{([^}]+)\}/g, ':$1');
const integrityOps = specOps('api/sunrey-integrity-v1.openapi.yaml', '/v1/integrity');
const verificationOps = specOps('api/sunrey-verification-v1.openapi.yaml', '/v1/verification');
for (const [label, ops, routes] of [['integrity', integrityOps, integrityRoutes], ['verification', verificationOps, verificationRoutes]]) {
  for (const op of ops) {
    check(`coverage: ${op.method} ${op.path} is mounted`, routes.some((r) => r.method === op.method && r.path === toRoute(op.path)));
  }
  for (const r of routes) {
    check(`coverage: mounted ${label} route ${r.method} ${r.path} is specified`, ops.some((op) => op.method === r.method && toRoute(op.path) === r.path));
  }
}

// ── 2. Every operation: envelope or error shape, I1, I3, I4 labels ────────────────────────────────
const expectError = {
  'GET /v1/integrity/export': true, // needs civic:export developer scope
  'POST /v1/integrity/claims/{claimId}/rebuttals': true, // needs a representative signature
  'POST /v1/integrity/claims/{claimId}/challenges': true, // empty body
  'POST /v1/verification/tokens/redeem': true,
  'GET /v1/verification/assignments': true, // needs a verifier session
  'POST /v1/verification/ballots/commit': true,
  'POST /v1/verification/ballots/reveal': true,
  'GET /v1/verification/gold-feedback': true,
  'POST /v1/verification/vouchers/request': true,
};
const operations = [];
for (const [ops, routes] of [[integrityOps, integrityRoutes], [verificationOps, verificationRoutes]]) {
  for (const op of ops) {
    const key = `${op.method} ${op.path}`;
    const rightOfReply = /\/claims\/\{claimId\}\/(rebuttals|challenges)$/.test(op.path);
    const path = op.path.replace(/\{([^}]+)\}/g, (_m, name) =>
      encodeURIComponent((name === 'id' ? idFor[op.path] : rightOfReply && name === 'claimId' ? RIGHT_OF_REPLY_CLAIM : fixtures[name]) ?? 'unknown'));
    const query = op.method === 'GET' && !op.path.endsWith('/events') ? { asOf: AS_OF } : op.path.endsWith('/events') ? { format: 'json' } : {};
    const res = await call(routes, op.method, path, { query, body: op.method === 'POST' ? {} : undefined });
    const id = `${op.operationId}`;
    operations.push({ operationId: op.operationId, method: op.method, path: op.path, status: res.status });
    if (op.path.endsWith('/events') && !expectError[key]) {
      check(`${id}: 200`, res.status === 200, String(res.status));
      for (const event of res.body?.data?.events ?? []) check(`${id}: event ${event.data?.sequence} envelope`, verifyEnvelope(plain(event)).ok);
    }
    if (expectError[key]) {
      check(`${id}: refused without credentials or body (4xx)`, res.status >= 400 && res.status < 500, String(res.status));
      checkErrorShape(id, res.body);
    } else {
      check(`${id}: 200`, res.status === 200, `${res.status} ${JSON.stringify(res.body?.error ?? '').slice(0, 120)}`);
      if (res.status === 200) {
        const outcome = verifyEnvelope(plain(res.body));
        check(`${id}: envelope digest recomputes`, outcome.ok, outcome.reason);
      }
    }
    checkI3(id, res.body);
    if (op.path.includes('/measures/')) {
      check(`${id}: NOT_A_RANKING label`, (res.body?.labels ?? []).includes('NOT_A_RANKING'));
      const moneyKeys = JSON.stringify(plain(res.body?.data ?? {})).match(new RegExp(`"[^"]*(${MONEY_KEY.source})[^"]*":`, 'gi')) ?? [];
      check(`${id}: I1 no money fields on measure response`, moneyKeys.length === 0, moneyKeys.join(','));
      const prod = await call(productionRoutes, op.method, path, { query });
      check(`${id}: PUBLICATION_DISABLED outside simulation/sandbox`, prod.body?.error?.code === 'PUBLICATION_DISABLED', String(prod.body?.error?.code));
    }
  }
}

// ── 3. I4 probes: ranking queries are refused ─────────────────────────────────────────────────────
for (const param of I4_FORBIDDEN_QUERY_PARAMS.slice(0, 6)) {
  for (const path of ['/v1/integrity/subjects', `/v1/integrity/measures/subjects/${WAVE8_FIXTURE_SUBJECT}/domains/${WAVE8_FIXTURE_DOMAIN}`]) {
    const res = await call(integrityRoutes, 'GET', path, { query: { asOf: AS_OF, [param]: 'desc' } });
    check(`I4: ${path} refuses ?${param}=`, res.status === 400 && res.body?.error?.code === 'INVALID_REQUEST', String(res.status));
  }
}

// ── 4. Event streams: SSE framing and AsyncAPI channels ───────────────────────────────────────────
const asyncapi = parseYaml(readFileSync(join(ROOT, 'api/sunrey-civic-events-v1.asyncapi.yaml'), 'utf8'));
const channels = new Set(Object.keys(asyncapi.channels ?? {}));
const sse = await call(integrityRoutes, 'GET', '/v1/integrity/events', { query: {} });
check('events: SSE content type', /text\/event-stream/.test(sse.contentType ?? ''), sse.contentType);
const replay = await call(integrityRoutes, 'GET', '/v1/integrity/events', { query: { format: 'json' } });
const events = replay.body?.data?.events ?? [];
check('events: replay non-empty', events.length > 0);
for (const event of events) {
  check(`events: ${event.data?.channel} is an AsyncAPI channel`, channels.has(event.data?.channel));
}
const badChannel = await call(integrityRoutes, 'GET', '/v1/integrity/events', { query: { format: 'json', subscribe: 'notAChannel' } });
check('events: unknown channel refused', badChannel.status === 400);

// ── 5. SkyRey chain reads (chain RPC state envelope, ADR-0057) ────────────────────────────────────
const skyreyOps = specOps('api/sunrey-chain-v1.openapi.yaml', '/v1/skyrey');
for (const op of skyreyOps) {
  const path = op.path.replace('{epoch}', '1').replace('{serialDigest}', '0'.repeat(64)).replace('{txId}', 'tx-unknown');
  const res = dispatchSkyreyChainHttp({ method: 'GET', path });
  const ok = res.status === 200 || (res.status === 404 && /\{/.test(op.path));
  check(`${op.operationId}: served (200, or 404 for an unknown id)`, ok, String(res.status));
  checkI3(op.operationId, res.body);
}

// ── Report ────────────────────────────────────────────────────────────────────────────────────────
const failed = checks.filter((c) => !c.ok);
const report = {
  schema: 'sunrey.civic_api_conformance.v1',
  asOf: AS_OF,
  specs: [
    'api/sunrey-integrity-v1.openapi.yaml',
    'api/sunrey-verification-v1.openapi.yaml',
    'api/sunrey-civic-events-v1.asyncapi.yaml',
    'api/sunrey-chain-v1.openapi.yaml#/v1/skyrey',
  ],
  operations: operations.length + skyreyOps.length,
  checks: checks.length,
  passed: checks.length - failed.length,
  failed: failed.length,
  status: failed.length === 0 ? 'PASS' : 'FAIL',
  failures: failed,
  operationResults: operations,
};
if (!process.argv.includes('--no-write')) {
  writeFileSync(join(HERE, 'latest-report.json'), `${JSON.stringify(report, null, 2)}\n`);
}
console.log(`civic API conformance: ${report.status} — ${report.passed}/${report.checks} checks over ${report.operations} operations`);
for (const f of failed) console.log(`  FAIL ${f.id}${f.detail ? ` (${f.detail})` : ''}`);
process.exit(failed.length === 0 ? 0 : 1);
