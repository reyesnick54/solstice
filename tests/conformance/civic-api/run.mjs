#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CIVIC_PLATFORM_OPERATIONS, dispatchCivicHttp } from '@solstice/civic-integrity/api';
import { createCivicApiRuntimeReady } from '@solstice/civic-integrity/civic-platform-fixture';
import { I4_FORBIDDEN_QUERY_PARAMS } from '@solstice/civic-integrity/api';
import { assertNoI4ResponseFields } from '@solstice/civic-integrity/api';
import { scanPublicCivicJson } from '@solstice/civic-integrity/api';
import { WAVE8_FIXTURE_SUBJECT } from '../../../packages/civic-integrity/src/measures/fixtures-wave8.ts';

const here = dirname(fileURLToPath(import.meta.url));
const runtime = await createCivicApiRuntimeReady();
const depsSimulation = Object.freeze({ runtime, environment: 'simulation', deploymentTier: 'development' });
const depsProduction = Object.freeze({ runtime, environment: 'production', deploymentTier: 'production' });
const sampleClaim = runtime.listClaims()[0]?.claimId ?? 'cip.claim.wave5.borealis.budget.en.v1';

const results = [];

function materializePath(pattern) {
  return pattern
    .replace('{subjectId}', WAVE8_FIXTURE_SUBJECT)
    .replace('{claimId}', sampleClaim)
    .replace('{sourceId}', 'source.alpina.gazette')
    .replace('{epochId}', runtime.verificationEpochs[0]?.epochId ?? 'epoch.wave9.fixture');
}

async function probe(op, extra = {}) {
  const path = materializePath(op.path);
  const res = await dispatchCivicHttp(extra.deps ?? depsSimulation, {
    method: op.method,
    path,
    query: extra.query ?? { asOf: '2026-05-31T00:00:00.000Z' },
    headers: extra.headers ?? {},
    body: extra.body,
  });
  const verifierOps = new Set(['commitVerifierBallot', 'revealVerifierBallot']);
  const ok =
    res.status < 500 &&
    (res.status < 400 || res.status === 404 || (verifierOps.has(op.operationId) && res.status === 400)) &&
    !(op.operationId === 'postCivicInstitutionalRebuttal' && res.status !== 200);
  results.push({ operationId: op.operationId, status: res.status, ok });
  return res;
}

for (const op of CIVIC_PLATFORM_OPERATIONS) {
  if (op.operationId === 'postCivicInstitutionalRebuttal') {
    const claimRow = runtime.listClaims().find((row) => row.claimId === sampleClaim);
    await probe(op, {
      body: {
        rebuttalId: 'rebuttal.wave9.conformance',
        claimId: sampleClaim,
        subjectId: claimRow?.subjectId ?? WAVE8_FIXTURE_SUBJECT,
        statementUtf8: 'Institutional reply (fixture).',
      },
      headers: { 'x-sunrey-developer-key': 'civic-institution' },
    });
    continue;
  }
  if (op.operationId === 'requestVerifierParticipationToken') {
    await probe(op, {
      headers: { 'x-sunrey-developer-key': 'civic-verifier' },
      body: {
        epochId: runtime.verificationEpochs[0]?.epochId ?? 'epoch.wave9.fixture',
        epochPseudonym: runtime.fixtureEpochPseudonym,
      },
    });
    continue;
  }
  if (op.operationId === 'commitVerifierBallot' || op.operationId === 'revealVerifierBallot') {
    await probe(op, { headers: { 'x-sunrey-developer-key': 'civic-verifier' }, body: {} });
    continue;
  }
  if (op.operationId === 'listCivicMeasuresForSubject') {
    await probe(op, { headers: { 'x-sunrey-developer-key': 'civic-paid' } });
    continue;
  }
  await probe(op);
}

const unpaidMeasures = await dispatchCivicHttp(depsSimulation, {
  method: 'GET',
  path: `/api/v1/civic/subjects/${WAVE8_FIXTURE_SUBJECT}/measures`,
  query: {},
  headers: {},
  body: undefined,
});
results.push({
  check: 'paid_measures_without_key',
  ok: unpaidMeasures.status === 403 && unpaidMeasures.body?.code === 'LICENSE_REQUIRED',
});

const productionMeasures = await dispatchCivicHttp(depsProduction, {
  method: 'GET',
  path: `/api/v1/civic/subjects/${WAVE8_FIXTURE_SUBJECT}/measures`,
  query: { asOf: '2026-05-31T00:00:00.000Z' },
  headers: { 'x-sunrey-developer-key': 'civic-paid' },
  body: undefined,
});
results.push({
  check: 'publication_disabled_production',
  ok: productionMeasures.status === 403 && productionMeasures.body?.code === 'PUBLICATION_DISABLED',
});

for (const param of I4_FORBIDDEN_QUERY_PARAMS) {
  const i4 = await dispatchCivicHttp(depsSimulation, {
    method: 'GET',
    path: `/api/v1/civic/subjects/${WAVE8_FIXTURE_SUBJECT}/measures`,
    query: { [param]: '1' },
    headers: { 'x-sunrey-developer-key': 'civic-paid' },
    body: undefined,
  });
  results.push({ check: `i4_query_${param}`, ok: i4.status === 400 || i4.status === 403 });
}

const meta1 = await dispatchCivicHttp(depsSimulation, {
  method: 'GET',
  path: '/api/v1/civic/meta',
  query: { asOf: '2026-05-31T00:00:00.000Z' },
  headers: {},
  body: undefined,
});
const meta2 = await dispatchCivicHttp(depsSimulation, {
  method: 'GET',
  path: '/api/v1/civic/meta',
  query: { asOf: '2026-05-31T00:00:00.000Z' },
  headers: {},
  body: undefined,
});
results.push({
  check: 'as_of_stable_digest',
  ok:
    meta1.body &&
    meta2.body &&
    meta1.body?.envelopeDigest === meta2.body?.envelopeDigest,
});
let i3Clean = true;
try {
  scanPublicCivicJson(meta1.body);
} catch {
  i3Clean = false;
}
results.push({ check: 'i3_meta_clean', ok: i3Clean });
let i4Clean = true;
try {
  assertNoI4ResponseFields(meta1.body);
} catch {
  i4Clean = false;
}
results.push({ check: 'i4_meta_fields', ok: i4Clean });

const report = { generatedAt: new Date().toISOString(), results };
report.reportDigest = createHash('sha256').update(JSON.stringify(report.results), 'utf8').digest('hex');
const out = join(here, 'latest-report.json');
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
const failed = results.filter((row) => row.ok === false);
if (failed.length > 0) {
  console.error('civic-api conformance failures', failed);
  process.exit(1);
}
console.log(JSON.stringify({ ok: true, reportDigest: report.reportDigest, out }));