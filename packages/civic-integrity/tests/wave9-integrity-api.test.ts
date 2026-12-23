import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { CIP_API_ENVELOPE_SCHEMA } from '../src/api/envelope.ts';
import { CIVIC_INTEGRITY_PUBLIC_ROUTES, CIVIC_INTEGRITY_READ_ROUTES } from '../src/api/routes.ts';
import { CivicIntegrityApiService } from '../src/api/service.ts';
import { workPackagePassesI3 } from '../src/gate/i3-scan.ts';

const require = createRequire(import.meta.url);
const ROOT = join(import.meta.dirname, '../../..');
const { checkApiSpecs } = require(join(ROOT, 'scripts/check-api-specs.mjs')) as {
  checkApiSpecs: (root: string) => { findings: string[]; files: number };
};

const CLAIM = 'civic.claim.api.fixture.001';
const T0 = asUtcInstant('2026-06-02T12:00:00.000Z');
const T_BEFORE_CLAIM = asUtcInstant('2026-06-02T11:58:00.000Z');

describe('Wave 9 civic integrity API (P9.3)', () => {
  it('parses OpenAPI and lists civic integrity operations', () => {
    const api = checkApiSpecs(ROOT);
    assert.deepEqual(api.findings, []);
    const spec = readFileSync(join(ROOT, 'api/sunrey-integrity-v1.openapi.yaml'), 'utf8');
    for (const route of CIVIC_INTEGRITY_PUBLIC_ROUTES) {
      const [, path] = route.split(' ');
      assert.ok(spec.includes(path ?? ''), route);
    }
    assert.ok(CIVIC_INTEGRITY_READ_ROUTES.length >= 3);
  });

  it('returns envelope-wrapped claim reads with anchored record digests and asOf', () => {
    const api = new CivicIntegrityApiService({ nowUtc: T0 });
    const claim = api.getClaim(CLAIM, T0);
    assert.equal(claim.ok, true);
    if (!claim.ok) return;
    assert.equal(claim.body.schema, CIP_API_ENVELOPE_SCHEMA);
    assert.ok(claim.body.labels.includes('NOT_A_RANKING'));
    assert.match(claim.body.envelopeDigest, /^[0-9a-f]{64}$/);
    assert.equal(claim.body.provenance.graphSnapshotDigest, claim.body.data.anchoredRecord.graphDigest);
    assert.equal(claim.body.data.gateStatus, 'CORROBORATED');
    assert.ok(claim.body.data.anchoredRecord.graphDigest.length > 0);
    assert.ok(claim.body.data.anchoredRecord.merkleLeafCount > 0);
    assert.ok(workPackagePassesI3([claim.body as unknown as Record<string, unknown>]));

    const missing = api.getClaim(CLAIM, T_BEFORE_CLAIM);
    assert.equal(missing.ok, false);
    if (missing.ok) return;
    assert.equal(missing.status, 404);

    const rebuttals = api.getRebuttals(CLAIM, T0);
    assert.equal(rebuttals.ok, true);
    if (!rebuttals.ok) return;
    assert.equal(rebuttals.body.data.items.length, 0);

    const challenges = api.getChallenges(CLAIM, T0);
    assert.equal(challenges.ok, true);
    if (!challenges.ok) return;
    assert.equal(challenges.body.data.items.length, 0);
  });
});